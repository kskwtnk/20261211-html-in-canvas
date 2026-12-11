# HTML in Canvas × スクロール・モーションブラー

[前回の Progressive blur](https://qiita.com/kskwtnk/items/23c2fa682e9381514de6) に続き、HTML を Canvas 内に配置し、スクロール中の文字や画像に縦方向のぼかしをかけるデモです。依存パッケージはありません。

## 実行

```sh
python3 -m http.server 8000
```

Chrome 157 以降など HTML in Canvas と WebGPU に対応したブラウザで http://localhost:8000 を開いてスクロールします。WebGPU には localhost または HTTPS が必要です。非対応環境では通常の HTML を表示します。

## 段階ごとのサンプル

各ディレクトリは単独で動作します。同じサーバーを起動して、順番に開いてください。

1. [step1](http://localhost:8000/step1/)：普通の HTML を表示します。
2. [step2](http://localhost:8000/step2/)：HTML を Canvas に取り込み、加工せず表示します。
3. [step3](http://localhost:8000/step3/)：固定幅で下側に軌跡を伸ばします。
4. [step4](http://localhost:8000/step4/)：スクロール速度に応じてぼかし幅を変えます。
5. [step5](http://localhost:8000/step5/)：速度を指数的に減衰させ、停止後のぼかしを滑らかに消します。完成版と同じ実装です。

## 仕組み

- Canvas の直下にある `drawable` なスクロール領域を WebGPU テクスチャに取り込みます。
- `scrollTop` の変化と時間差から速度を求め、WGSL で縦方向の複数点を平均します。移動方向の後方にぼかしが伸び、速度が大きいほどサンプリングの範囲が広がります。幅は最大 36 CSS ピクセルです。
- スクロール停止後は速度を時定数 35 ms で指数的に減衰させ、元の鮮明な表示に戻します。`prefers-reduced-motion: reduce` の場合はブラーを無効にします。
- スクロールバーがぼけないよう、Canvas の外側に配置してスクロール位置を同期します。

ぼかしは現在の画像を縦方向に平均する近似で、過去フレームの軌跡ではありません。スクロール対象はページ全体ではなく Canvas 内の領域です。

軌跡の計算、停止時の違い、採用の経緯は [実装メモ](NOTES.md) を参照してください。

## 撮影画像

スクロール中の画面収録から切り出した[ブラーが見える画像](images/scroll-blur.png)と[別の候補](images/scroll-blur-alternative.png)、[停止時の画像](images/scroll-still.png)を保存しています。いずれもページ部分をトリミングした元のフレームで、カーソルを含みます。

## 方式の比較計測

ローカルサーバー起動後、対応ブラウザで http://localhost:8000/benchmark/ を開き、結果が出るまでタブを表示したままにします。指数減衰方式と履歴方式の固定コピーを各3回、順序を入れ替えて同じサイズの iframe 内で実行します。今回の結果は [計測結果](benchmark/RESULTS.md) に記録しています。

各回は静止時の paint 数を1秒計測し、`scrollTop` を JavaScript で4秒間往復させ、その後1秒の paint 数を計測します。結果には移動距離、`requestAnimationFrame` の間隔と25ミリ秒を超えた回数、Canvas の画素数も含みます。これは実際のホイール操作や GPU 処理時間そのものを計測するものではなく、ブラウザ・画面サイズ・他の負荷・タブの表示状態などで変わります。`benchmark/old-app.js` と `benchmark/blur.wgsl` はコミット `a12686f` の固定コピー、`benchmark/history/` は比較時の履歴方式の固定コピーです。
