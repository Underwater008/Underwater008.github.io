// Where each range of mountains lies in the texture: metres (x0, z0 away from the eye), metres per texel, place and size in texels.
#pragma once
struct Rect { float x0, z0, d; int u, v, w, h; };
static const int AW = 4096, AH = 2048;
static const Rect RECTS[] = {
  {-2060, -350, 1.25f, 0, 0, 2048, 2048},   // A, on the left, and the shoulder behind the eye
  {400, -20, 3.2f, 2048, 0, 1668, 1165},    // B, right, three kilometres off
  {-3700, 3180, 3.5f, 2048, 1173, 1236, 550}, // C, left again
  {560, 5600, 5.0f, 3296, 1173, 720, 330},  // D, half in the air
  {-3700, 9280, 9.0f, 2048, 1731, 930, 317}, // E, the end of the valley
  {-3720, -1190, 5.0f, 3724, 0, 346, 412}, // the far shoulder of A
};
