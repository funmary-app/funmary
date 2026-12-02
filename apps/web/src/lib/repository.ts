import repository from '../../../../repository.json' with { type: 'json' };

// リポジトリの URL。値はルートの repository.json にまとめている
export const REPOSITORY_URL = `https://github.com/${repository.repository}`;
