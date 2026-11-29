# NUSC 部活動管理システム

部活動の活動登録・欠席連絡を管理するWebアプリケーションです。

## 技術スタック
- Next.js 14 (App Router) + TypeScript
- Tailwind CSS + Lucide React
- Prisma + PostgreSQL

## セットアップ

```bash
cp .env.example .env
```

`.env` に次を入れてください。値はサンプルのまま使わないでください。

- `DATABASE_URL`: PostgreSQL の接続先
- `SESSION_SECRET`: 32文字以上のランダムな文字列
- `ADMIN_NAME`: 最初の管理者の名前
- `ADMIN_PASSWORD`: 最初の管理者のパスワード（8文字以上）

```bash
npm install
npx prisma db push
npm run dev
```

→ http://localhost:3000 を開く

画面のログインは、名前と個人のパスワードです。管理者がまだ一人もいないときだけ、`ADMIN_NAME` と `ADMIN_PASSWORD` で最初の管理者を作ります。

すでに管理者の行があり、パスワードが古い平文のままなら、`ADMIN_NAME` をその管理者の名前に合わせ、`ADMIN_PASSWORD` に新しいパスワードを入れてログインすると、その行だけハッシュに置き換わります。ハッシュになったあとは、環境変数のパスワードでは入れません。

生徒は管理者が登録し、そのとき個人のパスワードを決めます。

## 機能
### 管理者（青テーマ）
- 生徒の一覧・新規登録・パスワード変更
- 活動日の登録
- 欠席者の確認

### 生徒（緑テーマ）
- 活動カレンダーの閲覧
- 欠席連絡の送信
- 連絡済み確認

## データについて
画面の出欠は PostgreSQL に保存します。`/api` 以下には、再起動で消える別のメモリ上の見本データもあります。見本の利用者に、ソースへ書いた共通パスワードはありません。
