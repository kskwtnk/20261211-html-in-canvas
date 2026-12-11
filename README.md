# HTML in Canvas × スクロール・モーションブラー

[前回の Progressive blur](https://qiita.com/kskwtnk/items/23c2fa682e9381514de6) に続き、HTML を Canvas 内に配置し、スクロール中の文字や画像に縦方向のぼかしをかけるデモです。依存パッケージはありません。

## 実行

```sh
python3 -m http.server 8000
```

Chrome 157 以降など HTML in Canvas と WebGPU に対応したブラウザで http://localhost:8000 を開いてスクロールします。WebGPU には localhost または HTTPS が必要です。非対応環境では通常の HTML を表示します。

## 仕組み

- Canvas の直下にある `drawable` なスクロール領域を WebGPU テクスチャに取り込みます。
- `scrollTop` の変化と時間差から速度を求め、WGSL で縦方向の複数点を平均します。速度が大きいほどサンプリングの範囲が広がり、最大 36 CSS ピクセルになります。
- スクロール停止後は速度を指数的に減衰させ、元の鮮明な表示に戻します。`prefers-reduced-motion: reduce` の場合はブラーを無効にします。
- スクロールバーがぼけないよう、Canvas の外側に配置してスクロール位置を同期します。

ぼかしは現在の画像を縦方向に平均する近似で、過去フレームの軌跡ではありません。スクロール対象はページ全体ではなく Canvas 内の領域です。
