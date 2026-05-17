# スタンプデコったー

写真に絵文字スタンプを重ねて、Xなどに投稿しやすい画像を作るWebアプリです。

公開URL: https://x-emoji-stamp-decotter.web.app/

スマホで写真を選び、絵文字スタンプをのせて、加工した画像を共有シートまたは画像保存で使えるようにします。

## 写真の扱い

このアプリはフロントエンドのみで動作します。

- 選択した写真はサーバーへアップロードしません。
- 写真の加工はブラウザ内のCanvasで行います。
- 作成した画像の共有はWeb Share APIを使います。
- Xへの直接API投稿は行いません。
- Web Share APIが使えない環境では、画像保存またはダウンロードにフォールバックします。

Firebase Hostingは、ビルド済みの静的ファイルを配信するために使っています。

## 主な機能

- 端末内の写真選択
- Canvas上での画像プレビュー
- 絵文字スタンプの追加
- スタンプの移動、拡大縮小、回転、削除
- 画質を選んでPNG画像を書き出し
- Web Share APIによる共有
- 画像保存/ダウンロードへのフォールバック
- PWA対応

## 技術構成

- React
- Vite
- TypeScript
- Konva / react-konva
- lucide-react
- Firebase Hosting

## ローカル開発

```bash
npm install
npm run dev
```

Viteが表示するローカルURLをブラウザで開きます。

## 確認コマンド

```bash
npm run typecheck
npm run build
```

## デプロイ

Firebase Hostingへデプロイする場合は、次のコマンドを使います。

```bash
npm run deploy
```

このスクリプトは `npm run build` を実行したあと、`firebase deploy --only hosting` を実行します。

## ライセンス

このリポジトリのコードは、サービスの仕組みを確認できるように参考公開しています。
再配布、商用利用、別サービスへの転用を検討する場合は、事前にご相談ください。

## 利用ライブラリについて

このソフトウェアには、MIT License、Apache License 2.0、BSD License、ISC Licenseなどで配布されているライブラリが含まれています。
各ライブラリのライセンスは、それぞれの配布元のライセンス条件に従います。

## 連絡先

お問い合わせは、X（旧Twitter） [@p_lolo](https://x.com/p_lolo) へDMでお送りください。
