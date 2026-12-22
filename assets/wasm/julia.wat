;; julia.wat: escape-time kernel for julia.scr, z = z*z + c, by hand.
;;
;; Two entry points, one contract. Both write one i32 per pixel, row by row,
;; and must agree bit for bit with the reference in scripts/test-toys.mjs:
;;
;;   simd    four pixels abreast in one v128
;;   scalar  the same arithmetic, one pixel at a time, for the race
;;
;; Input:   $out   address of the first word, 16-byte aligned
;;          $w     pixels per row, a multiple of 4
;;          $h     rows in the picture, used to centre it on the origin
;;          $rows  rows to compute from the top. The set maps onto itself when
;;                 turned half a revolution, so the caller only needs h/2.
;;          $max   iteration limit
;;          $cr $ci  the constant c     $step  distance between pixels
;;
;; Output:  max*256 for a point that never left, otherwise n*256 - f where n
;;          is the pass that saw |z|2 >= 256 and f (0..256) is how far past it
;;          landed. The limit is 256, not 4, to make f smooth.
;;
;; f needs a logarithm, and an f32 already is one: exponent on top, mantissa
;; below. Read as an integer, less the bits of 256.0, shifted down so eight
;; binades fill eight bits.
;;
;; Build: node scripts/build-julia.mjs

(module
  (memory (export "memory") 1)

  ;; ------------------------------------------------------------------
  ;; Lanes:  $x $y   z            $y0    this row's start value of y. It is
  ;;         $x2 $y2 squares             reloaded into $y for every group, so
  ;;         $m      |z|2 now            it must never be iterated on itself.
  ;;         $mag    |z|2, held from the pass where the lane escaped
  ;;         $live   all ones while the lane is inside, else zero
  ;;         $n      passes survived
  ;; ------------------------------------------------------------------
  (func (export "simd")
    (param $out i32) (param $w i32) (param $h i32) (param $rows i32)
    (param $max i32) (param $cr f32) (param $ci f32) (param $step f32)
    (local $row i32) (local $end i32) (local $k i32)
    (local $cx v128) (local $cy v128) (local $scale v128) (local $limit v128)
    (local $first v128) (local $col v128) (local $y0 v128)
    (local $x v128) (local $y v128) (local $x2 v128) (local $y2 v128)
    (local $m v128) (local $mag v128) (local $live v128) (local $n v128)

    local.get $cr
    f32x4.splat
    local.set $cx
    local.get $ci
    f32x4.splat
    local.set $cy
    local.get $step
    f32x4.splat
    local.set $scale
    v128.const f32x4 256 256 256 256
    local.set $limit

    v128.const f32x4 0 1 2 3            ;; columns 0-3, centred
    local.get $w
    i32.const 1
    i32.sub
    f32.convert_i32_s
    f32.const 0.5
    f32.mul
    f32x4.splat
    f32x4.sub
    local.set $first

    loop $next_row
      local.get $row                    ;; y0 = (row - (h-1)/2) * step
      f32.convert_i32_s
      local.get $h
      i32.const 1
      i32.sub
      f32.convert_i32_s
      f32.const 0.5
      f32.mul
      f32.sub
      local.get $step
      f32.mul
      f32x4.splat
      local.set $y0

      local.get $first
      local.set $col
      local.get $out                    ;; end = out + w*4
      local.get $w
      i32.const 2
      i32.shl
      i32.add
      local.set $end

      loop $next_four
        local.get $col
        local.get $scale
        f32x4.mul
        local.set $x
        local.get $y0
        local.set $y
        v128.const i32x4 0 0 0 0
        local.set $n
        v128.const i32x4 -1 -1 -1 -1
        local.set $live
        local.get $max
        local.set $k

        block $all_out
          loop $iterate
            local.get $x                ;; m = x*x + y*y
            local.get $x
            f32x4.mul
            local.tee $x2
            local.get $y
            local.get $y
            f32x4.mul
            local.tee $y2
            f32x4.add
            local.tee $m

            local.get $mag              ;; mag = live ? m : mag
            local.get $live
            v128.bitselect
            local.set $mag

            local.get $n                ;; n = n - (m < 256)
            local.get $m                ;; true is -1, so this counts up,
            local.get $limit            ;; and a lane that is out adds 0.
            f32x4.lt                    ;; NaN compares false: it stays out.
            local.tee $live
            i32x4.sub
            local.set $n

            local.get $live             ;; four stragglers or none
            v128.any_true
            i32.eqz
            br_if $all_out

            local.get $x                ;; y = 2xy + ci
            local.get $x
            f32x4.add
            local.get $y
            f32x4.mul
            local.get $cy
            f32x4.add
            local.set $y
            local.get $x2               ;; x = xx - yy + cr
            local.get $y2
            f32x4.sub
            local.get $cx
            f32x4.add
            local.set $x

            local.get $k                ;; BCT, more or less
            i32.const 1
            i32.sub
            local.tee $k
            br_if $iterate
          end
        end

        local.get $out                  ;; n*256 - f, f only where not live
        local.get $n
        i32.const 8
        i32x4.shl
        local.get $mag
        v128.const i32x4 0x43800000 0x43800000 0x43800000 0x43800000
        i32x4.sub
        i32.const 18
        i32x4.shr_s
        local.get $live
        v128.andnot
        i32x4.sub
        v128.store

        local.get $col
        v128.const f32x4 4 4 4 4
        f32x4.add
        local.set $col
        local.get $out
        i32.const 16
        i32.add
        local.tee $out
        local.get $end
        i32.lt_u
        br_if $next_four
      end

      local.get $row
      i32.const 1
      i32.add
      local.tee $row
      local.get $rows
      i32.lt_s
      br_if $next_row
    end)

  ;; ------------------------------------------------------------------
  ;; One pixel at a time. No mask to carry: an escaped pixel just leaves.
  ;; ------------------------------------------------------------------
  (func (export "scalar")
    (param $out i32) (param $w i32) (param $h i32) (param $rows i32)
    (param $max i32) (param $cr f32) (param $ci f32) (param $step f32)
    (local $row i32) (local $col i32) (local $n i32) (local $f i32)
    (local $y0 f32) (local $x f32) (local $y f32)
    (local $x2 f32) (local $y2 f32) (local $m f32)

    loop $next_row
      local.get $row                    ;; y0 = (row - (h-1)/2) * step
      f32.convert_i32_s
      local.get $h
      i32.const 1
      i32.sub
      f32.convert_i32_s
      f32.const 0.5
      f32.mul
      f32.sub
      local.get $step
      f32.mul
      local.set $y0
      i32.const 0
      local.set $col

      loop $next_pixel
        local.get $col                  ;; x = (col - (w-1)/2) * step
        f32.convert_i32_s
        local.get $w
        i32.const 1
        i32.sub
        f32.convert_i32_s
        f32.const 0.5
        f32.mul
        f32.sub
        local.get $step
        f32.mul
        local.set $x
        local.get $y0
        local.set $y
        i32.const 0
        local.set $n
        i32.const 0
        local.set $f

        block $out_of_here
          loop $iterate
            local.get $x                ;; m = x*x + y*y
            local.get $x
            f32.mul
            local.tee $x2
            local.get $y
            local.get $y
            f32.mul
            local.tee $y2
            f32.add
            local.tee $m
            f32.const 256
            f32.lt
            i32.eqz
            if
              local.get $m              ;; the logarithm, once
              i32.reinterpret_f32
              i32.const 0x43800000
              i32.sub
              i32.const 18
              i32.shr_s
              local.set $f
              br $out_of_here
            end

            local.get $x                ;; y = 2xy + ci
            local.get $x
            f32.add
            local.get $y
            f32.mul
            local.get $ci
            f32.add
            local.set $y
            local.get $x2               ;; x = xx - yy + cr
            local.get $y2
            f32.sub
            local.get $cr
            f32.add
            local.set $x

            local.get $n
            i32.const 1
            i32.add
            local.tee $n
            local.get $max
            i32.lt_s
            br_if $iterate
          end
        end

        local.get $out                  ;; n*256 - f
        local.get $n
        i32.const 8
        i32.shl
        local.get $f
        i32.sub
        i32.store

        local.get $out
        i32.const 4
        i32.add
        local.set $out
        local.get $col
        i32.const 1
        i32.add
        local.tee $col
        local.get $w
        i32.lt_s
        br_if $next_pixel
      end

      local.get $row
      i32.const 1
      i32.add
      local.tee $row
      local.get $rows
      i32.lt_s
      br_if $next_row
    end)
)
