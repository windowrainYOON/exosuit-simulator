// Covers a shape on a grid with few axis-aligned rectangles: again and again the rectangle inside `allow` that covers most
// of what is left of `in`. gcc -O3 -shared -fPIC -o fit.so fit.c
#include <stdlib.h>
#include <string.h>
int fit(const unsigned char *in, const unsigned char *allow, int w, int h, int maxn, int min_gain, int *out) {
  int n = 0, *P = malloc(sizeof(int) * (w + 1) * (h + 1)), *H = malloc(sizeof(int) * (w + 1)), *st = malloc(sizeof(int) * (w + 2)); unsigned char *left = malloc(w * h);
  memcpy(left, in, w * h);
  while (n < maxn) {
    memset(P, 0, sizeof(int) * (w + 1));
    for (int y = 0; y < h; y++) { int s = 0; P[(y + 1) * (w + 1)] = 0; for (int x = 0; x < w; x++) { s += left[y * w + x]; P[(y + 1) * (w + 1) + x + 1] = P[y * (w + 1) + x + 1] + s; } }
    memset(H, 0, sizeof(int) * (w + 1));
    int best = 0, barea = 0, bx0 = 0, bx1 = 0, by0 = 0, by1 = 0;
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) H[x] = allow[y * w + x] ? H[x] + 1 : 0;
      H[w] = 0; int sp = 0;
      for (int x = 0; x <= w; x++) {
        while (sp && H[st[sp - 1]] >= H[x]) {
          int hh = H[st[--sp]], x0 = sp ? st[sp - 1] + 1 : 0; if (!hh) continue;
          int y0 = y - hh + 1, g = P[(y + 1) * (w + 1) + x] - P[y0 * (w + 1) + x] - P[(y + 1) * (w + 1) + x0] + P[y0 * (w + 1) + x0], a = hh * (x - x0);
          if (g > best || (g == best && a < barea)) { best = g; barea = a; bx0 = x0; bx1 = x; by0 = y0; by1 = y + 1; }
        }
        st[sp++] = x;
      }
    }
    if (best < min_gain || !best) break;
    // cut off rows and columns that hold nothing of the shape
    #define ANYROW(y) ({ int r = 0; for (int x = bx0; x < bx1; x++) r += in[(y) * w + x]; r * 3 >= bx1 - bx0; })
    #define ANYCOL(x) ({ int r = 0; for (int y = by0; y < by1; y++) r += in[y * w + (x)]; r * 3 >= by1 - by0; })
    while (by1 - by0 > 1 && !ANYROW(by0)) by0++; while (by1 - by0 > 1 && !ANYROW(by1 - 1)) by1--;
    while (bx1 - bx0 > 1 && !ANYCOL(bx0)) bx0++; while (bx1 - bx0 > 1 && !ANYCOL(bx1 - 1)) bx1--;
    out[n * 4] = bx0; out[n * 4 + 1] = by0; out[n * 4 + 2] = bx1; out[n * 4 + 3] = by1; n++;
    int hit = 0;
    for (int y = by0; y < by1; y++) for (int x = bx0; x < bx1; x++) { hit += left[y * w + x]; left[y * w + x] = 0; }
    if (!hit) break;
  }
  free(P); free(H); free(st); free(left); return n;
}
