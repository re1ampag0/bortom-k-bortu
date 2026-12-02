#!/bin/sh
# Builds every STL of the order from the .scad files (OpenSCAD 2021+). Run from tools/3d-markers.
set -e
mkdir -p stl
for k in hull sails guns crew soul; do openscad -q -D "kind=\"$k\"" -o "stl/pawn-$k.stl" pawn.scad; done
for g in 02 04 06; do openscad -q -D "gap=0.${g#0}" -o "stl/slider-hull-gap$g.stl" slider.scad; done
openscad -q -D 'letter="Ж"' -o stl/ship-zh.stl ship.scad
openscad -q -D 'letter="М"' -o stl/ship-m.stl ship.scad
openscad -q -D 'letter="И"' -o stl/ship-i.stl ship.scad
openscad -q -D 'letter="Г"' -o stl/ship-g.stl ship.scad
