// 自前で配るフォント (@fontsource) を、CSS に埋め込まずにファイルのまま配る。

/**
 * vite.config.js の build.assetsInlineLimit に渡す。フォントは CSS に base64 で埋め込まない。
 * @fontsource の CSS は全部のページで最初に読まれるので、小さいフォントのファイルが埋め込まれると、画面に出ない字の範囲の分までその CSS に入ってしまうため。
 * ファイルのままなら、ブラウザは画面にある字の範囲のファイルだけを読む。
 * フォント以外は、Vite の既定の判断に任せる (undefined を返す)
 * @param {string} file
 */
export const keepFontsAsFiles = (file) => (/\.woff2?$/.test(file) ? false : undefined);
