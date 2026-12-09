// A rail glued on the board face along a track + a slider that rides on it and frames the current cell («накладная
// направляющая»). The rail lies under the row of cells (where the small caption is now); the slider's arm reaches up over
// the cell. The plastic of the slider is the ship's colour; the track icon is raised on it.
//   openscad -D 'part="rail"' -D cells=13 -o rail-13.stl rail.scad
//   openscad -D 'part="slider"' -D clear=0.25 -o rail-slider-c25.stl rail.scad
// Print the rail flat (flange down), the slider standing on its end (the channel vertical). PLA or PETG.
// Glue with a thin double-sided tape; the rail's end stop at x = 0, a drop of hot glue closes the other end.
include <icons.scad>

part   = "slider";   // "rail" | "slider" | "both" (both = a preview on a piece of board)
kind   = "hull";
cells  = 4;          // cells on the track: rail length = (cells − 1) · pitch + cell
pitch  = 14;
cell   = 13;
clear  = 0.25;       // slider play round the rail head: try 0.15 / 0.25 / 0.35
// rail profile (y across, z up): a flange to glue, then a dovetail head whose sides lean out at 45° — no overhang to
// sag in printing, and the slider cannot lift off
flange_w = 8;   flange_h = 0.8;
neck_w   = 3.2; head_w   = 6.0;
dt_h     = (head_w - neck_w) / 2;        // 45°: 1.4 mm
rail_h   = flange_h + dt_h;              // 2.2
stop_l   = 2.0;                          // an end stop at x = 0; close the other end after fitting the slider
gap_to_cell = 1.0;   // from the flange's edge to the cell's near edge
// slider
s_len  = 14;         // along the rail = the pitch
wall   = 1.2;
roof   = 1.2;
win    = 11.6;
frame  = 1.4;
icon_h = 0.8;
$fn = 32;

rail_len = (cells - 1) * pitch + cell;
cell_y0  = flange_w / 2 + gap_to_cell;           // the cell's near edge from the rail's centre line

module dovetail(c = 0) {   // the head grown by c all round (c = the slider's play)
  polygon([[-neck_w / 2 - c, flange_h - 0.01], [neck_w / 2 + c, flange_h - 0.01], [head_w / 2 + c, rail_h + c], [-head_w / 2 - c, rail_h + c]]);
}
module rail_profile() {
  translate([-flange_w / 2, 0]) square([flange_w, flange_h]);
  dovetail();
}
module rail() {       // x along the track
  rotate([90, 0, 90]) linear_extrude(rail_len) rail_profile();
  translate([0, -flange_w / 2, 0]) cube([stop_l, flange_w, rail_h + 1.2]);     // the end stop
}
// the slider's profile: a block over the head with a dovetail channel (play `clear`), open at the bottom
module slider_profile() {
  ow = head_w + 2 * clear + 2 * wall;
  difference() {
    translate([-ow / 2, flange_h + clear]) square([ow, rail_h + clear + roof - flange_h]);
    dovetail(clear);
    translate([-neck_w / 2 - clear, 0]) square([neck_w + 2 * clear, flange_h + 0.5]);
  }
}
module slider() {
  top = rail_h + clear + roof;     // the roof's top
  difference() {
    union() {
      translate([-s_len / 2, 0, 0]) rotate([90, 0, 90]) linear_extrude(s_len) slider_profile();
      // the arm from the roof over the cell, with the window frame
      translate([-s_len / 2, -(head_w / 2 + clear + wall) + 0.3, top - 1.4]) cube([s_len, head_w / 2 + clear + wall - 0.3 + cell_y0 + cell + frame, 1.45]);
    }
    translate([-win / 2, cell_y0 + (cell - win) / 2, -1]) cube([win, win + frame + 2, top + 2]);   // open at the far end: the number stays visible
  }
  translate([0, 0, top - 0.01]) linear_extrude(icon_h + 0.01) scale(0.62) track_icon(kind);
}
if (part == "rail") rail();
else if (part == "slider") slider();
else { color("tan") rail(); color("brown") translate([pitch * 2 + cell / 2, 0, 0]) slider(); }
