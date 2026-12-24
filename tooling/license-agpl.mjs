import { readFileSync, writeFileSync } from 'node:fs';

const LF = String.fromCharCode(10);
const CR = String.fromCharCode(13);

const src = process.argv[2];
if (!src) {
  console.error('usage: node license-agpl.mjs <agpl.txt>');
  process.exit(1);
}
const text = readFileSync(src, 'utf8').split(CR).join('');
if (text.indexOf('GNU AFFERO GENERAL PUBLIC LICENSE') < 0 || text.indexOf('END OF TERMS AND CONDITIONS') < 0) {
  console.error('unexpected agpl text');
  process.exit(1);
}
const notice = [
  '',
  '---------------------------------------------------------------------------',
  'Copyright (c) 2026 张文涛',
  '',
  '本仓库自有代码以 GNU Affero General Public License v3.0（AGPL-3.0-only）授权，全文见上。',
  '站点内容（文字、图片、设计素材等）另按 CC BY-NC 4.0 授权，见 licenses/CONTENT-LICENSE.txt。',
  'src/vendor/** 与 src/features/avatar/live2d/** 下的第三方副本保留各自上游许可，见 src/vendor/PROVENANCE.md。',
  ''
].join(LF);
writeFileSync('LICENSE', text + notice);

const pkg = readFileSync('package.json', 'utf8');
const from = '"license": "BSD-3-Clause"';
if (pkg.split(from).length !== 2) {
  console.error('package.json license field not found');
  process.exit(1);
}
writeFileSync('package.json', pkg.replace(from, '"license": "AGPL-3.0-only"'));

const rd = readFileSync('README.md', 'utf8');
const marker = '## 许可协议';
const at = rd.indexOf(marker);
if (at < 0) {
  console.error('README section missing');
  process.exit(1);
}
const section = [
  '## 许可协议',
  '',
  '本项目代码与内容使用不同协议，第三方副本另有其上游许可。',
  '',
  '- **站点代码**：GNU AGPL-3.0（`AGPL-3.0-only`），Copyright (c) 2026 张文涛，详见 [LICENSE](LICENSE)',
  '- **站点内容**：文字、图片、设计素材、插画等采用 CC BY-NC 4.0，详见 [licenses/CONTENT-LICENSE.txt](licenses/CONTENT-LICENSE.txt)',
  '- **第三方副本**：`src/vendor/**`、`src/features/avatar/live2d/**` 保留各自上游许可（MIT / 0BSD / Live2D 自有条款），不因本仓库协议而变更，逐包清单见 [src/vendor/PROVENANCE.md](src/vendor/PROVENANCE.md)',
  '',
  'AGPL 的实际含义：你可以自由阅读、修改、自用，也可以自己部署；但**如果你修改后把它作为网络服务对外提供**，你必须同样以 AGPL 开放你的修改。内容与代码分开授权，转载或商用前请分别查看对应条款。',
  ''
].join(LF);
writeFileSync('README.md', rd.slice(0, at) + section);
console.log('ok: LICENSE ' + text.length + ' chars, README replaced at ' + at);
