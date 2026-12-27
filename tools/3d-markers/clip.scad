// Edge clip (скоба-бегунок): a C-clip that rides along the edge of a stiff board (2 mm card + prints + lamination)
// and frames one cell of a track that runs along that edge. The plastic is the ship's colour, the track icon is raised
// on the top arm. One part fits every track whose cells lie cell_near…cell_near+cell from the board edge.
//   openscad -D squeeze=-0.2 -o clip-m02.stl clip.scad     (try squeeze = -0.2 / 0 / +0.2 on the real board)
// Print ON ITS SIDE: the C profile lies on the bed (the 14 mm width is the print height) — no supports, layers run
// round the bend, so the clip springs instead of snapping. PETG.
include <icons.scad>

kind     = "hull";
board_t  = 2.2;    // measured board thickness, mm (2 mm card + two prints + matt film ≈ 2.2–2.4)
squeeze  = 0.0;    // the jaw gap = board_t + squeeze; the ridge below takes another ridge_h off it
width    = 14;     // along the edge = the track pitch (covers 0.5 mm of each neighbour's frame)
spine    = 2.0;    // the back of the C
top_t    = 1.6;    // the top arm over the board face
bot_t    = 1.8;    // the bottom arm under the board
bot_len  = 10;     // how far the bottom arm reaches in
ridge_h  = 0.4;    // a round ridge across the tip of the bottom arm: the grip (and the spring)
cell_near = 12.6;  // the cell's near edge from the board edge (the Hull now: 210 − 197.4)
cell     = 13;
win      = 11.6;   // the window over the cell (frame 1.2 mm each side)
frame    = 1.4;
icon_h   = 0.8;

gap   = board_t + squeeze;
reach = cell_near + cell + frame;
$fn = 32;

// x — along the edge, y — in from the edge (the board is y ≥ 0), z — up (the board's face is z = 0)
module c_body() {
  translate([-width / 2, -spine, 0]) cube([width, spine + reach, top_t]);                       // top arm
  translate([-width / 2, -spine, -gap - bot_t]) cube([width, spine, gap + bot_t + top_t]);       // spine
  translate([-width / 2, -spine, -gap - bot_t]) cube([width, spine + bot_len, bot_t]);           // bottom arm
  translate([0, bot_len - 1.2, -gap]) scale([1, 1, ridge_h / 0.8]) rotate([0, 90, 0])
    cylinder(r = 0.8, h = width, center = true);                                                  // grip ridge
}
difference() {
  c_body();
  translate([-win / 2, cell_near + (cell - win) / 2, -1]) cube([win, win + frame + 2, top_t + 2]);  // the window, open at the far end: the number over the cell stays visible
}
// the track icon on the top arm, between the edge and the window
translate([0, cell_near / 2 - 0.2, top_t - 0.01]) linear_extrude(icon_h + 0.01) scale(0.95) track_icon(kind);
