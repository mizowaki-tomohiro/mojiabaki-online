# 文字暴きオンライン

リアルタイム対戦ワードゲーム - 単語を隠して持ち、攻撃で一文字ずつ開示していく対戦ゲーム

![サイバーパンクUI](https://img.shields.io/badge/UI-Cyberpunk-00f5ff)
![プレイヤー](https://img.shields.io/badge/Players-2~8人-ff00ff)
![WebSocket](https://img.shields.io/badge/通信-WebSocket-green)

---

##  遊び方

### ゲームの目的
- 各プレイヤーは秘密の単語を持つ
- 五十音から文字を選んで攻撃し、他プレイヤーの単語を暴く
- 自分の単語が全て開示されたら脱落
- **最後まで生き残った人が勝利！**

### ゲームフロー

1. **ルーム作成** - ホストがお題と制限文字数を設定
2. **プレイヤー参加** - ルームIDを共有して招待
3. **単語入力** - お題に沿った単語を秘密裏に入力
4. **バトル開始** - 順番に五十音から1文字を選択
5. **攻撃判定**
   - **ヒット**: 選んだ文字が誰かの単語に含まれていたら、その位置が開示される → 連続攻撃！
   - **ミス**: 誰にも含まれていなかったら、次のプレイヤーへ
6. **勝利** - 最後の生存者が勝利！

---

##  運用方法

### 必要環境
- Node.js 16以上
- npm

### サーバー起動

```bash
# ディレクトリに移動
cd ~/moji-abaki/server

# 依存関係をインストール（初回のみ）
npm install

# サーバーを起動
npm start
```

### サーバー停止

```bash
# ターミナルで Ctrl + C を押す
# または別のターミナルから:
pkill -f "node server.js"
```

### プレイ方法

1. サーバー起動後、ブラウザで以下にアクセス:
   ```
   http://localhost:3000
   ```

2. **ローカルネットワークで遊ぶ場合**:
   - 同じWi-Fiに接続されたデバイスから、サーバーのIPアドレスにアクセス
   - 例: `http://<IP-address>:3000`
   - IPアドレスは `ifconfig` または `ipconfig` で確認

3. **インターネット越しに遊ぶ場合**:
   - ngrok等のトンネリングサービスを使用
   ```bash
   ngrok http 3000
   ```

---

## 📁 ファイル構成

```
moji-abaki/
├── server/
│   ├── package.json    # Node.js設定
│   └── server.js       # WebSocketサーバー
├── client/
│   ├── index.html      # メインHTML
│   ├── style.css       # サイバーパンクCSS
│   └── app.js          # クライアントJS
└── README.md           # このファイル
```

---

##  設定オプション

| 項目 | デフォルト | 説明 |
|------|----------|------|
| ポート | 3000 | 環境変数 `PORT` で変更可能 |
| 切断タイムアウト | 60秒 | 切断後、復帰を待つ時間 |
| 最大プレイヤー | 8人 | 1ルームあたり |

---

##  画面説明

- **ロビー**: ルームID表示、参加者一覧、ゲーム開始
- **単語入力**: お題に沿った単語をひらがなで入力
- **バトル**: 五十音パネルで攻撃、開示状態を確認
- **結果**: 勝者発表、全員の単語を公開

---

##  トラブルシューティング

### サーバーに接続できない
- ファイアウォールでポート3000を許可しているか確認
- `localhost` ではなく `127.0.0.1` を試す

#### macOSのファイアウォール設定（より安全な方法）
ファイアウォールを完全にオフにするのではなく、Node.jsのみを許可することをお勧めします。

```bash
# 1. Node.jsのパスを確認
which node
# 出力例: /usr/local/bin/node

# 2. Node.jsを許可リストに追加（パスは上記の結果に合わせてください）
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --add /usr/local/bin/node
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --unblockapp /usr/local/bin/node

# 3. ファイアウォールをオンに戻す
sudo /usr/libexec/ApplicationFirewall/socketfilterfw --setglobalstate on
```

### 画面が表示されない
- ブラウザのキャッシュをクリア
- 開発者ツールでエラーを確認

---

##  他のPCへのデプロイ

### 1. プロジェクトをコピー

```bash
# moji-abaki フォルダ全体をUSBやクラウド等で移動先PCにコピー
```

### 2. Node.js をインストール

移動先PCに Node.js がない場合:
- https://nodejs.org/ からダウンロード＆インストール
- または: `brew install node` (Mac) / `winget install OpenJS.NodeJS` (Windows)

### 3. 依存関係をインストール

```bash
cd /path/to/moji-abaki/server
npm install
```

### 4. サーバー起動

```bash
npm start
```

---

## バックグラウンド実行（ターミナルを閉じても動く）

**注意**: 通常の `npm start` ではターミナルを閉じるとサーバーも終了します。

### 方法1: pm2 を使う（推奨）

```bash
# pm2 をインストール（初回のみ）
npm install -g pm2

# バックグラウンドで起動
cd /path/to/moji-abaki/server
pm2 start server.js --name moji-abaki

# 状態確認
pm2 status

# ログ確認
pm2 logs moji-abaki

# 停止
pm2 stop moji-abaki

# 再起動
pm2 restart moji-abaki

# PC再起動時も自動起動（オプション）
pm2 startup
pm2 save
```

### 方法2: nohup を使う（Mac/Linux）

```bash
cd /path/to/moji-abaki/server
nohup node server.js > server.log 2>&1 &

# プロセス確認
ps aux | grep server.js

# 停止
pkill -f "node server.js"
```

### 方法3: screen を使う（Mac/Linux）

```bash
# screenをインストール（なければ）
# Mac: brew install screen
# Linux: apt install screen

# 新しいセッションを開始
screen -S moji-abaki

# サーバー起動
cd /path/to/moji-abaki/server && npm start

# セッションをデタッチ（Ctrl+A → D）

# 再アタッチ
screen -r moji-abaki
```

---