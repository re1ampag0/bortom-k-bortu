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
# trackers (docs/ideas/trackers.md): magnet pawns, edge clips, rails + sliders, the click dial
for k in hull sails guns crew soul; do openscad -q -D "kind=\"$k\"" -D magnet=true -o "stl/pawn-$k-mag6.stl" pawn.scad; done
openscad -q -D magnet=true -D magnet_d=8.4 -o stl/pawn-hull-mag8.stl pawn.scad
openscad -q -D squeeze=-0.2 -o stl/clip-hull-m02.stl clip.scad
openscad -q -D squeeze=0 -o stl/clip-hull-0.stl clip.scad
openscad -q -D squeeze=0.2 -o stl/clip-hull-p02.stl clip.scad
openscad -q -D squeeze=0.4 -o stl/clip-hull-p04.stl clip.scad
for k in sails guns crew; do openscad -q -D "kind=\"$k\"" -o "stl/clip-$k-0.stl" clip.scad; done
for c in 15 25 35; do openscad -q -D 'part="slider"' -D "clear=0.$c" -o "stl/rail-slider-c$c.stl" rail.scad; done
for n in 3 4 13; do openscad -q -D 'part="rail"' -D "cells=$n" -o "stl/rail-$n.stl" rail.scad; done
openscad -q -D 'part="base"' -o stl/dial-base.stl dial.scad
openscad -q -D 'part="base"' -D bump_h=0.4 -o stl/dial-base-b04.stl dial.scad
openscad -q -D 'part="pin"' -o stl/dial-pin.stl dial.scad
for n in 9 11 12; do openscad -q -D 'part="disc"' -D "top_n=$n" -o "stl/dial-disc-$n.stl" dial.scad; done
openscad -q -D 'part="disc"' -D top_n=11 -D bump_h=0.4 -o stl/dial-disc-11-b04.stl dial.scad
node stl-bin.mjs stl/dial-*.stl stl/pawn-*-mag*.stl stl/clip-*.stl stl/rail-*.stl
