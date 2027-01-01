// 本番のエントリーポイント (リリースの server.js になる)。adapter-node のエントリーポイントを読み込む前に、環境変数を整える。
// 起動の手順は systemd の unit の ExecStart=/usr/bin/node server.js。
import { prepareAdapterEnv } from './lib/server/adapter-env.ts';

prepareAdapterEnv(process.env);

// adapter-node のエントリーポイントは、リリースの中で server.js の隣の build/ にある。
// URL を実行時に組み立てるのは、ビルドのときに読み込み先を解決させず、そのまま残すため
// eslint-disable-next-line no-unsanitized/method -- 読み込み先は固定の相対パスで、外からの値は入らない
await import(new URL('./build/index.js', import.meta.url).href);
