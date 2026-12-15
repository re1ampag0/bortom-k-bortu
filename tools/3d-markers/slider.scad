// The pilot slider for the Hull strip («как рамка на календаре»): a sleeve that rides along a track strip
// (paper on card). A window over the current cell; the track's name on the plate above it.
// The strip (pilot-strip.svg): 24 mm high, cells 13 mm at a 14 mm pitch, the cell 8.5 mm below the strip's top edge,
// the number printed INSIDE the cell. Measure the strip's thickness and set strip_t; print the three gaps.
//   openscad -D gap=0.4 -o slider-gap04.stl slider.scad
// Print standing on its end (the tunnel vertical): no supports needed.

strip_t = 2.0;   // measured thickness of the strip, mm (paper 300 g on 1.5–2 mm card)
strip_h = 24;    // strip height, mm
gap     = 0.4;   // play: try 0.2 / 0.4 / 0.6
wall    = 1.6;   // wall thickness
width   = 18;    // along the strip (pitch 14: covers 2 mm of each neighbour's rim only)
win     = 12;    // the window over the 13 mm cell
cell_top = 8.5;  // the cell's top edge below the strip's top edge
cell     = 13;
label   = "КОРПУС";
text_size = 3.0;
text_h  = 0.6;   // raised letters
font    = "DejaVu Sans:style=Bold";

in_h = strip_h + gap;            // inner height (y)
in_t = strip_t + gap;            // inner thickness (z)
out_h = in_h + 2 * wall;
out_t = in_t + 2 * wall;
win_cy = wall + gap / 2 + cell_top + cell / 2;   // from the sleeve's top outer edge

// x — along the strip, y — up the strip (top edge at y = out_h), z — out of the strip (front face at z = out_t)
difference() {
  cube([width, out_h, out_t]);
  translate([-1, wall, wall]) cube([width + 2, in_h, in_t]);                 // the tunnel for the strip
  translate([(width - win) / 2, out_h - win_cy - win / 2, out_t - wall - 1])  // the window
    cube([win, win, wall + 2]);
}
// the label between the window and the top edge
label_cy = (out_h + (out_h - win_cy + win / 2)) / 2;
translate([width / 2, label_cy, out_t - 0.01]) linear_extrude(text_h + 0.01)
  resize([min(width - 2.4, len(label) * text_size * 0.75), 0], auto = true)
    text(label, size = text_size, font = font, halign = "center", valign = "center");
