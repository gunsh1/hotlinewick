# HOTLINE WICK

『Hotline Miami』型のトップダウン・アクションを主軸に、『John Wick』的な
「防ぐ・崩す・奪う」を近距離戦へ追加したガンフー・アクション。
企画書は [hotline_wick.txt](hotline_wick.txt)。

TypeScript + Canvas2D。追加ライブラリなし（Vite / vitest / playwright は開発用のみ）。

## 起動

```
npm install
npm run dev      # http://localhost:5173
```

```
npm test         # ロジックとステージ配置のテスト（197 件）
npm run build    # 型チェック + 本番ビルド
npm run smoke    # 実ブラウザで操作して例外と描画を確認（要 npm run dev）
```

`npm run smoke` は初回のみ `npx playwright install chromium` が必要。

## 操作

```
WASD          移動
マウス        照準

左クリック    攻撃 ─ 銃あり・遠距離   → 射撃
                   ├ 銃あり・密着     → 銃口逸らし → 至近射撃
                   ├ 近接武器         → 振り
                   ├ 素手・密着       → ガンフー打撃
                   └ 倒れた敵に密着   → フィニッシュ

右クリック    防弾スーツガード（押しっぱなし・移動速度低下）

E             拾う / 奪う ─ 怯んだ敵に密着 → 武器奪取
                          ├ 足元に武器   → 拾得
                          └ 健在な敵に密着 → 掴み（人間盾）

F             投擲（掴んでいる敵がいればその敵を投げ飛ばす）
Space         ダッシュ / ドア前ならドアキック
R             リロード（死亡時はリトライ）
Tab（長押し） 俯瞰
Q             エリアを最初からやり直す
ESC           操作一覧

F1 デバッグ表示   F2 レベルエディタ   F3 難易度切替   F4 音のオン/オフ
[ ] エリア送り
```

左クリックと E は状況で行動が変わる。**画面下中央に「今それを押すと何が起きるか」が常時表示される**ので、
意図しない行動が出た場合はまずそこを見る。

## ルール

| 項目 | 仕様 |
|---|---|
| 死亡 | 素の被弾は **1 発即死**。防弾スーツが肩代わりする |
| スーツ | 独立耐久。正面 ±62° のみ有効。戦闘中は回復せず、**エリアクリアで全回復** |
| ライフル | スーツを**貫通**する。遮蔽か接近でしか対処できない |
| ショットガン | 1 発でスーツを完全に崩す |
| 重装敵 | 正面からの弾を弾く。**背後・近接・ガンフー**でしか倒せない（崩せば装甲は無効） |
| 近接敵の攻撃 | スーツを無視する。ガードしたまま突っ込む戦法への回答 |
| リロード | マガジン + 予備マガジン。同じ武器を拾うと予備が増える |
| リトライ | エリア先頭から即座に。ロード画面・演出なし |
| 崩しの段階 | 打撃 → 怯み →（再度打撃）→ 転倒 → フィニッシュ |

## 設計上の要点

**固定タイムステップ 60Hz**（[src/core/loop.ts](src/core/loop.ts)）。
1 発即死のゲームで当たり判定や敵 AI がフレームレートで揺れると、
同じ操作が同じ結果にならず理不尽に感じられる。論理は必ず 1/60 秒刻み。

**音はイベントキュー経由**（[src/core/events.ts](src/core/events.ts)）。
発生したその場で敵に配信すると、反応が「更新順序のどこで音が鳴ったか」に
依存して不安定になる。1 フレーム遅延させてまとめて配信する。

**遮蔽の定義は 1 箇所**（[src/world/world.ts](src/world/world.ts)）。

| | 壁 | ガラス | 家具 | 閉じたドア |
|---|---|---|---|---|
| 移動 | ○ | ○ | ○ | ○ |
| 弾 | ○ | ○（割れる） | ○ | ○ |
| 視界 | ○ | × | × | ○ |
| 音 | ○ | ○ | × | ○ |

ガラスは見えるが弾は通る。家具は隠れられるが見える。この非対称が戦闘の判断を作る。

**ライトは環境にしか乗せない**（[src/render/lighting.ts](src/render/lighting.ts)）。
床・壁・家具だけを multiply で色付けし、キャラクター・武器・弾は常に明るいまま描く。
企画書 7 章の「一目で敵・武器・危険方向を認識できる視認性」と
8 章のネオン・ノワールを両立させるため、光を情報の遮蔽には使わない。
俯瞰キーでステージ全体を見渡せる仕様とも矛盾しない。

**状況自動判定は 1 ファイルに集約**（[src/systems/interact.ts](src/systems/interact.ts)）。
6 ボタン構成の最大のリスクは誤爆（掴みたいのに殴る）。判定を集約し、
HUD とデバッグ表示が同じ関数を読むことで、常に次に起きることを確認できる。

E の優先順位は **奪取 > 拾得 > 掴み**。拾得が最も頻度が高く「確実に効いてほしい」ため、
掴みより優先している。

## 構成

```
src/
  config/     tuning.ts（全バランス値） weapons.ts difficulty.ts
  core/       loop input events math rng
  world/      types collision world
  entities/   factory
  systems/    player shooting bullets actions gunfu damage sound interact
              ai/senses ai/brain ai/alert
  render/     renderer camera lighting sprites effects hud debug
  audio/      engine sfx music bridge     ← 外部ファイルなしで全合成
  levels/     schema loader campaign data/m1_nightclub data/m2_underground data/m3_museum
  editor/     editor.ts                   ← F2 のブラウザ内エディタ
tests/        collision senses damage weapons simulation
```

手触りの調整は [src/config/tuning.ts](src/config/tuning.ts) だけを触ればよい。

## ステージ

| ミッション | エリア | 主題 |
|---|---|---|
| 01 NIGHTCLUB | 5 | 侵入 → ドアと音 → ガラスとショットガン → 重装敵 → ライフル |
| 02 UNDERGROUND | 4 | 通路とドアで区切り、突入の連鎖を主題にする |
| 03 MUSEUM | 4 | 見通しが良く遮蔽が少ない。ガラスケースは見えるが弾を通す |

編集は **F2** のエディタで。左ドラッグで配置、右クリックで削除、
中ドラッグで視点移動、ホイールで敵の向き。SELECT + Shift クリックで巡回路を編集。
`EXPORT JSON` で出力し、`src/levels/data/*.ts` に貼れば追加できる。

## テスト

`tests/simulation.test.ts` は全 13 エリアを実際にシミュレートして、

- 敵や開始地点が壁・家具に埋まっていないか
- 8 秒間まわして NaN や例外が出ないか
- **一発の銃声で 2 体以上が同時に動きうるか**（企画書 5 章の中心要求）

を検証する。最後のものはレベルデザインの検査でもある。
敵が全員孤立していると AI が正しくても連鎖が起きず、企画書の狙いから外れるため。

## 未実装

企画書のうち今回入れていないもの。

- リザルト画面とランク（コンボ表示のみ実装）
- 敵の経路探索（簡易ステアリングのみ。遠回りはできない）
- ミッション間の演出・ストーリー
