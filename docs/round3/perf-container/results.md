GPU: ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver), 1000 x 625 at pixel ratio 1, 5 s per view, display limit removed.

| View | FPS before | FPS after | GPU before | GPU after | CPU before | CPU after |
|---|---|---|---|---|---|---|
| camp | 1.3 | 1.6 | 147 % | 127 % | 145 % | 128 % |
| play | 1.4 | 1.6 | 154 % | 135 % | 139 % | 137 % |
| map | 0.6 | 0.7 | 161 % | 158 % | 160 % | 160 % |

Draws per second the game asks for on a display without a 60 Hz limit (drawing itself switched off):

| Clock | Before | After |
|---|---|---|
| running | 64 | 59 |
| paused, view still | 58 | 29 |
