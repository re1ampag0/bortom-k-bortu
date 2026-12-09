// A track pawn: replaces the 11 mm paper marker on a ship board track. It lies in the 11.3 mm well of a 13 mm cell.
// The track icon is raised on top; the colour of the plastic is the ship's colour.
// Export one STL per kind:  openscad -D 'kind="hull"' -o pawn-hull.stl pawn.scad
// kinds: hull, sails, guns, crew, soul.
include <icons.scad>

kind   = "hull";
side   = 10.5;   // footprint, mm (the cell's well is 11.3)
base_h = 3.0;    // body height
icon_h = 1.2;    // icon relief height (paint its top white for contrast)
corner = 1.4;    // corner radius
chamfer = 0.5;   // top edge chamfer
icon_scale = 1.0; // the icons are drawn to fit an 8.4 mm square
magnet = false;  // true: a pocket underneath for a 6 x 2 mm round magnet (glue it in)
part = "all";    // "all" | "icon": the icon alone — the second colour for a multicolour printer
magnet_d = 6.4;   // +0.4 over the magnet: the first layer squeezes the entry
magnet_h = 2.3;   // +0.3: the pocket's roof is a bridge and sags 0.1–0.3 mm
magnet_chamfer = 0.3;

$fn = 40;
module rsquare(s, r) { offset(r = r) square(s - 2 * r, center = true); }

if (part == "icon") translate([0, 0, base_h - 0.01]) linear_extrude(icon_h + 0.01) scale(icon_scale) track_icon(kind);
else difference() {
  union() {
    hull() {
      linear_extrude(base_h - chamfer) rsquare(side, corner);
      linear_extrude(base_h) rsquare(side - 2 * chamfer, corner);
    }
    translate([0, 0, base_h - 0.01]) linear_extrude(icon_h + 0.01)
      scale(icon_scale) track_icon(kind);
  }
  if (magnet) translate([0, 0, -0.01]) {
    cylinder(d = magnet_d, h = magnet_h + 0.01);
    cylinder(d1 = magnet_d + 2 * magnet_chamfer, d2 = magnet_d, h = magnet_chamfer + 0.01);
  }
}
