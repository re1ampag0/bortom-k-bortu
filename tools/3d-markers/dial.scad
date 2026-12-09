// A click dial for a long track («как у сейфа»): a base with a fixed pointer and a turning disc with the numbers round
// its rim. A spring tongue in the base pushes a bump into one of n_pos dimples under the disc — it clicks at every number
// and does not turn by itself. The axle is a 5 mm Chicago screw (винт Чикаго, barrel = base_t + disc_t), or the printed
// pin (part="pin").
//   built in   (В): the base is glued to the board face (or screwed through a 5 mm hole in the board);
//   removable  (Д): three 6 × 2 magnets under the base hold it on a ferro sheet / steel washer in the board; base, disc and
//                   screw stay together, so the dial keeps its number when you lift it off to flip the board.
//   openscad -D 'part="base"' -o dial-base.stl dial.scad
//   openscad -D 'part="disc"' -D top_n=9 -o dial-disc-9.stl dial.scad      (top_n: the ship's Hull — 9, 11, 12)
// Print both flat, PETG (the tongue must spring). The BASE needs a support under the tongue only (paint it in the
// slicer): the tongue is an 11 mm cantilever over a 2 mm gap. Numbers: a second colour from the layer at disc_t (multicolour printer)
// or paint the raised tops with a white paint marker.
include <icons.scad>

part   = "both";    // "base" | "disc" | "numbers" | "pin" | "both" (preview); numbers = the second colour of the disc
kind   = "hull";
n_pos  = 13;        // click positions round the disc (0…12); a ship with less shows blanks after its top number
top_n  = 12;        // the highest number printed (the ship's start; a star marks it)
start  = -1;        // the start number (−1: = top_n)
base_d = 70;   base_t = 3.0;
disc_d = 60;   disc_t = 3.0;
axle_d = 5.3;       // the Chicago screw's barrel is 5 mm
head_d = 10.9; head_t = 1.1;   // the screw head's recess under the base: MEASURE the bought screw (heads are 9.5–10.4 mm,
                               // 1.5–2 mm thick) and set head_d = head + 0.5
top_recess = 0.4;   // the other head's recess on the disc. Between the heads: base_t + 0.3 + disc_t − head_t − top_recess
                    // = 4.8 mm: a Chicago screw with a 5 mm post leaves 0.2 mm axial play (the bump still sinks 0.4 mm). Print with 0.1 mm layers.
r_click = 21;       // the radius of the click bump and dimples
bump_h  = 0.6;      // how far the bump stands above the base (= the dimple depth); try 0.4 and 0.6
                    // the click ≈ 1.1 N at 0.6 (PETG, the bump 9.5 mm from the tongue's root)
tongue_w = 3.2; tongue_l = 11; tongue_t = 1.0;   // the spring tongue (PETG 1.0 mm springs ≈ 0.6 mm without cracking)
mag_d = 6.3; mag_h = 2.1; mag_r = 27; n_mag = 3;  // magnet pockets under the base (removable dial)
magnets = true;
num_size = 6.0;  num_h = 0.8;  num_r = 23.4;
font = "DejaVu Sans:style=Bold";
$fn = 48;

step = 360 / n_pos;
st = start < 0 ? top_n : start;

module star(r) { polygon([for (i = [0:9]) let(a = 90 + i * 36, rr = i % 2 ? r * 0.45 : r) [rr * cos(a), rr * sin(a)]]); }

module base() {
  difference() {
    union() {
      cylinder(d = base_d, h = base_t);
      // the pointer: a raised triangle on the base ring at 12 o'clock, its tip at the disc's rim
      translate([0, disc_d / 2 + 0.9, base_t - 0.01]) linear_extrude(1.2)   // clear of the disc's knurls
        polygon([[0, -0.6], [-3.4, 4.2], [3.4, 4.2]]);
      // the track icon at 6 o'clock on the ring
      translate([0, -(disc_d / 2 + 2.6), base_t - 0.01]) linear_extrude(0.8) scale(0.55) track_icon(kind);
      // a thin ring round the axle and one at the rim: the disc rides on them, not on the whole face
      translate([0, 0, base_t - 0.01]) difference() { cylinder(d = 12, h = 0.31); cylinder(d = axle_d, h = 1); }
      translate([0, 0, base_t - 0.01]) difference() { cylinder(d = disc_d - 2, h = 0.31); cylinder(d = disc_d - 5, h = 1); }
    }
    translate([0, 0, -1]) cylinder(d = axle_d, h = base_t + 3);
    translate([0, 0, -0.01]) cylinder(d = head_d, h = head_t);
    // the spring tongue at 6 o'clock under the disc: a U-slot round it, the tongue thinned from below so it can bend down
    rotate(-90) translate([r_click - tongue_l + 1.5, 0, 0]) {
      difference() {
        translate([0, -tongue_w / 2 - 0.8, -1]) cube([tongue_l + 0.8, tongue_w + 1.6, base_t + 2]);
        translate([-0.01, -tongue_w / 2, -2]) cube([tongue_l, tongue_w, base_t + 4]);
      }
      translate([-0.01, -tongue_w / 2, -0.01]) cube([tongue_l, tongue_w, base_t - tongue_t + 0.01]);
    }
    if (magnets) for (i = [0:n_mag - 1]) rotate(90 + i * 360 / n_mag) translate([mag_r, 0, -0.01]) cylinder(d = mag_d, h = mag_h);
  }
  // the bump at the tongue's free end (at radius r_click, 6 o'clock), standing on the base face
  rotate(-90) translate([r_click, 0, base_t + 0.3 - 0.01]) scale([1, 1, bump_h / 1.1]) sphere(d = 2.2, $fn = 24);
}

module numbers() {
  for (n = [0:n_pos - 1]) if (n <= top_n) rotate(-n * step) translate([0, num_r, disc_t - 0.01]) linear_extrude(num_h + 0.01)
    text(str(n), size = n > 9 ? num_size * 0.74 : num_size, font = font, halign = "center", valign = "center", spacing = n > 9 ? 0.92 : 1);
  rotate(-st * step) translate([0, num_r - 7.2, disc_t - 0.01]) linear_extrude(num_h + 0.01) star(2.4);
  translate([0, 0, disc_t - 0.01]) linear_extrude(num_h + 0.01) track_icon(kind);
}
module disc() {
  difference() {
    union() {
      cylinder(d = disc_d, h = disc_t);
      // numbers 0…top_n clockwise (turning the disc brings a number under the pointer at 12 o'clock), the start star
      // inside the start number, the track icon in the middle
      numbers();
    }
    translate([0, 0, -1]) cylinder(d = axle_d, h = disc_t + 3);
    // dimples under the disc, one per position; position n sits at the pointer when dimple n is over the bump (6 o'clock)
    for (n = [0:n_pos - 1]) rotate(-n * step + 180) translate([0, r_click, 0]) scale([1, 1, (bump_h + 0.1) / 1.3]) sphere(d = 2.6, $fn = 24);
    // knurls round the rim
    for (i = [0:47]) rotate(i * 7.5) translate([disc_d / 2 + 0.35, 0, -1]) cylinder(d = 1.6, h = disc_t + 2, $fn = 8);
    // the screw head's recess on top
    translate([0, 0, disc_t - top_recess]) cylinder(d = head_d, h = 1);
  }
}

// a printed axle instead of the screw: a split pin with a barb that snaps over the floor of the disc's top recess.
// No axial play: with play the bump lifts the disc instead of bending the tongue, and the dial stops clicking.
pin_catch = base_t + 0.3 + disc_t - top_recess + 0.05;
module pin() {
  difference() {
    union() {
      cylinder(d = head_d - 0.6, h = head_t - 0.05);
      cylinder(d = axle_d - 0.3, h = pin_catch + 1.4);
      translate([0, 0, pin_catch]) cylinder(d1 = axle_d + 0.7, d2 = axle_d - 0.6, h = 1.4);
    }
    translate([-0.7, -5, head_t + 1.0]) cube([1.4, 10, 10]);   // the split, so the barb squeezes through
  }
}

if (part == "base") base();
else if (part == "disc") disc();
else if (part == "numbers") numbers();
else if (part == "pin") pin();
else { color("#9c7a2c") base(); color("#c9a24a") translate([0, 0, base_t + 0.3]) disc(); }
