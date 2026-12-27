// Track icons as 2D shapes, centred on the origin, about 8 x 8 mm. No line is thinner than 0.9 mm
// (a 0.4 mm FDM nozzle draws it). Used by pawn.scad and slider.scad.

module icon_hull() {        // a ship's hull with a deck rail
  polygon([[-4.2, 0.6], [4.2, 0.6], [2.8, -2.6], [-2.8, -2.6]]);
  translate([-3.6, 1.5]) square([7.2, 0.9]);
  for (x = [-3.6, -0.45, 2.7]) translate([x, 0.6]) square([0.9, 1.2]);
}
module icon_sails() {       // a mast with two sails on a small hull
  translate([-0.45, -2.2]) square([0.9, 6.4]);
  polygon([[0.7, -1.4], [0.7, 4.0], [3.9, -1.4]]);
  polygon([[-0.7, -1.4], [-0.7, 2.6], [-3.3, -1.4]]);
  polygon([[-3.8, -2.2], [3.8, -2.2], [2.8, -3.6], [-2.8, -3.6]]);
}
module icon_guns() {        // a cannon: barrel on a wheel
  rotate(14) translate([-4.2, -0.9]) square([8.0, 1.9]);
  rotate(14) translate([3.4, -1.25]) square([0.9, 2.6]);   // muzzle ring
  translate([-1.4, -1.7]) circle(r = 1.9, $fn = 40);
  translate([-4.3, -3.8]) square([6.6, 0.9]);              // ground
}
module icon_crew() {        // a sailor: head and shoulders
  translate([0, 2.2]) circle(r = 1.6, $fn = 40);
  hull() {
    translate([-2.0, -0.1]) circle(r = 0.9, $fn = 24);
    translate([2.0, -0.1]) circle(r = 0.9, $fn = 24);
    translate([-3.3, -3.6]) square([6.6, 0.1]);
  }
}
module icon_soul() {        // a flask with a cork
  translate([0, -1.2]) circle(r = 2.7, $fn = 48);
  translate([-0.8, 0.8]) square([1.6, 2.2]);
  translate([-1.2, 2.9]) square([2.4, 1.1]);
}
module track_icon(kind) {
  if (kind == "hull") icon_hull();
  else if (kind == "sails") icon_sails();
  else if (kind == "guns") icon_guns();
  else if (kind == "crew") icon_crew();
  else if (kind == "soul") icon_soul();
}
