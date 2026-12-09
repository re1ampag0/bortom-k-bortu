// A rail glued on the board face along a track + a slider that rides on it and frames the current cell («накладная
// направляющая»). The rail lies under the row of cells (where the small caption is now); the slider's arm reaches up over
// the cell. The plastic of the slider is the ship's colour; the track icon is raised on it.
//   openscad -D 'part="rail"' -D cells=13 -o rail-13.stl rail.scad
//   openscad -D 'part="slider"' -D clear=0.25 -o rail-slider-c25.stl rail.scad
// Print the rail flat (flange down), the slider standing on its end (the channel vertical). PLA or PETG.
include <icons.scad>

part   = "slider";   // "rail" | "slider" | "both" (both = a preview on a piece of board)
kind   = "hull";
cells  = 4;          // cells on the track: rail length = (cells − 1) · pitch + cell
pitch  = 14;
cell   = 13;
clear  = 0.25;       // slider play round the rail head: try 0.15 / 0.25 / 0.35
// rail profile (y across, z up): flange, neck, head — a T with an undercut the slider grips
flange_w = 8;   flange_h = 0.8;
neck_w   = 3.2; neck_h   = 1.0;
head_w   = 6.0; head_h   = 1.2;
rail_h   = flange_h + neck_h + head_h;   // 3.0
gap_to_cell = 1.0;   // from the flange's edge to the cell's near edge
// slider
s_len  = 14;         // along the rail = the pitch
wall   = 1.2;
lip    = neck_h - 0.3;          // the lips under the head (they ride in the neck)
win    = 11.6;
frame  = 1.4;
icon_h = 0.8;
$fn = 32;

rail_len = (cells - 1) * pitch + cell;
cell_y0  = flange_w / 2 + gap_to_cell;           // the cell's near edge from the rail's centre line

module rail_profile() {
  translate([-flange_w / 2, 0]) square([flange_w, flange_h]);
  translate([-neck_w / 2, flange_h - 0.01]) square([neck_w, neck_h + 0.02]);
  translate([-head_w / 2, flange_h + neck_h]) square([head_w, head_h]);
}
module rail() {       // x along the track
  rotate([90, 0, 90]) linear_extrude(rail_len) rail_profile();
}
// the slider's channel profile (y across, z up): around the head with `clear` play, lips under the head
module slider_profile() {
  iw = head_w + 2 * clear; ih = head_h + 2 * clear; z0 = flange_h + clear;   // the lips sit just above the flange
  difference() {
    translate([-iw / 2 - wall, z0]) square([iw + 2 * wall, lip + ih + wall]);
    translate([-iw / 2, z0 + lip]) square([iw, ih]);                                   // the head's room
    translate([-(neck_w + 2 * clear) / 2, z0 - 0.01]) square([neck_w + 2 * clear, lip + 0.02]);   // the neck's slot
  }
}
module slider() {
  top = flange_h + clear + lip + head_h + 2 * clear + wall;     // the roof's top
  difference() {
    union() {
      translate([-s_len / 2, 0, 0]) rotate([90, 0, 90]) linear_extrude(s_len) slider_profile();
      // the arm from the roof over the cell, with the window frame
      translate([-s_len / 2, -(head_w / 2 + clear + wall) + 0.3, top - 1.4]) cube([s_len, head_w / 2 + clear + wall - 0.3 + cell_y0 + cell + frame, 1.45]);
    }
    translate([-win / 2, cell_y0 + (cell - win) / 2, -1]) cube([win, win, top + 2]);
  }
  translate([0, 0, top - 0.01]) linear_extrude(icon_h + 0.01) scale(0.62) track_icon(kind);
}
if (part == "rail") rail();
else if (part == "slider") slider();
else { color("tan") rail(); color("brown") translate([pitch * 2 + cell / 2, 0, 0]) slider(); }
