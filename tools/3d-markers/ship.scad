// A ship figure for the battle scheme («Схема боя»): stands in the 34 mm nest instead of the 30 mm card ship token.
// A generic sailing ship on a round base; the plastic is the ship's colour, the ship's letter is cut under the base.
//   openscad -D 'letter="Ж"' -o ship-zh.stl ship.scad

letter = "Ж";
base_d = 30;     // the card token's size (the nest is 34)
base_h = 2.0;
L = 24;          // hull length
B = 8;           // beam
D = 5;           // hull height above the base
mast_h = 15;
font = "DejaVu Sans:style=Bold";
$fn = 64;

module hull_body() {
  intersection() {
    // side profile (x along the ship, z up), extruded across the beam
    rotate([90, 0, 0]) linear_extrude(B + 2, center = true)
      polygon([[-L / 2, D + 1.2], [-L / 2 + 1, 0], [L / 2 - 4, 0], [L / 2, D], [L / 2 - 1.5, D], [-L / 2 + 4, D], [-L / 2 + 4, D + 1.2]]);
    // plan view: a pointed bow at +x, a square stern
    linear_extrude(D + 2)
      polygon([[-L / 2, -B / 2 + 0.5], [L / 2 - 7, -B / 2], [L / 2, 0], [L / 2 - 7, B / 2], [-L / 2, B / 2 - 0.5]]);
  }
}
// fore-and-aft sails (in the x-z plane, 1.2 mm thick): seen from both sides of the table. Each stands on the deck with its
// leading edge on a mast — printable without supports; nothing reaches past the base.
module sail_xz(pts) { rotate([90, 0, 0]) linear_extrude(1.2, center = true) polygon(pts); }
deck = base_h + D;
difference() {
  union() {
    cylinder(d = base_d, h = base_h - 0.5);
    translate([0, 0, base_h - 0.5]) cylinder(d1 = base_d, d2 = base_d - 1, h = 0.5);
    translate([0, 0, base_h - 0.01]) hull_body();
    for (m = [[-4, mast_h], [4, mast_h - 2]]) translate([m[0], 0, deck - 0.5]) cylinder(d = 2.0, h = m[1], $fn = 20);
    // main sail aft of the main mast, fore sail aft of the fore mast, a jib from the fore mast down to the bow
    sail_xz([[-4, deck - 0.01], [-4, deck + mast_h - 2], [-9.5, deck - 0.01]]);
    sail_xz([[4, deck - 0.01], [4, deck + mast_h - 4], [-1.5, deck - 0.01]]);
    sail_xz([[4.5, deck + mast_h - 5], [4.5, deck - 0.01], [L / 2 - 2.5, deck - 0.01]]);
    // a pennant on the main mast
    translate([-4, 0, deck - 0.5 + mast_h - 3.6]) rotate([90, 0, 0]) linear_extrude(1.0, center = true)
      polygon([[0, 0], [-2.6, 3.6], [0, 3.6]]);
  }
  // the ship's letter under the base (for sorting; colour tells the ship at the table)
  translate([0, 0, -0.01]) linear_extrude(0.6) mirror([1, 0, 0])
    text(letter, size = 12, font = font, halign = "center", valign = "center");
}
