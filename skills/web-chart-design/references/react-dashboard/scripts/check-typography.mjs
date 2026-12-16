// check-typography.mjs - 校验 React 参考稿遵守 docs/typography.md 的字号令牌约束。
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');
const CSS_FILE = join(SRC, 'index.css');
const TYPOGRAPHY_FILE = join(SRC, 'lib', 'typography.ts');
const TOKEN_KEYS = ['caption', 'ui', 'body', 'input', 'section', 'title', 'metric'];

const HELP = `check-typography - 校验 React 参考稿的字号令牌与排版约束

USAGE
  node scripts/check-typography.mjs [选项]

OPTIONS
  -h, --help   显示本帮助并退出

检查范围
  - src/index.css 必须清空 Tailwind 默认字号并定义 12/14/16/20/24 令牌
  - src/lib/typography.ts 的 TYPE_SCALE_PX 必须与 CSS 令牌一致，画布字号不小于 12px
  - src 下组件与样式禁止任意字号、默认 Tailwind 字号类、字重 700+、leading-* 覆盖与硬编码 font-size

退出码
  0 通过 / 1 发现违规 / 2 用法错误`;

function parseArgs(argv) {
  if (argv.length === 0) return { help: false };
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) {
    return { help: true };
  }
  return { error: `未知参数：${argv.join(' ')}` };
}

function walk(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, files);
    } else if (['.ts', '.tsx', '.css'].includes(extname(entry))) {
      files.push(full);
    }
  }
  return files;
}

function toPx(value, unit) {
  return unit === 'rem' ? value * 16 : value;
}

function parseCssTokens(css) {
  const reset = /--text-\*:\s*initial\s*;/.test(css);
  const tokens = {};
  const pattern = new RegExp(`--text-(${TOKEN_KEYS.join('|')}):\\s*([\\d.]+)(rem|px)\\s*;`, 'g');
  for (const match of css.matchAll(pattern)) {
    tokens[match[1]] = toPx(Number(match[2]), match[3]);
  }
  return { reset, tokens };
}

function parseTsTokens(source) {
  const block = source.match(/export const TYPE_SCALE_PX = \{([\s\S]*?)\} as const;/);
  if (!block) return null;
  const tokens = {};
  for (const match of block[1].matchAll(/(\w+):\s*(\d+)/g)) {
    tokens[match[1]] = Number(match[2]);
  }
  const chartBlock = source.match(/export const CHART_FONT = \{([\s\S]*?)\} as const;/);
  const literalChartSizes = chartBlock
    ? [...chartBlock[1].matchAll(/:\s*(\d+)\s*,?/g)].map((m) => Number(m[1]))
    : [];
  return { tokens, literalChartSizes };
}

function checkSourceFile(file, source, violations) {
  const checks = [
    {
      pattern: /\btext-\[[^\]]+\]/g,
      message: '禁止任意字号 / arbitrary text 值，改用字号令牌',
    },
    {
      pattern: /\btext-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl)\b/g,
      message: '禁止 Tailwind 默认字号类，改用项目字号令牌',
    },
    {
      pattern: /\bfontSize:\s*\d+/g,
      message: '画布字号必须引用 src/lib/typography.ts 的 CHART_FONT',
    },
    {
      pattern: /\bfont-(?:bold|extrabold|black)\b/g,
      message: '字重只用 400 / 500 / 600，不使用 bold 及以上',
    },
    {
      pattern: /font-weight:\s*(?:700|800|900)\b/g,
      message: 'CSS 字重只用 400 / 500 / 600',
    },
    {
      pattern: /\bleading-(?:none|tight|snug|normal|relaxed|loose|\d+(?:\.\d+)?)\b/g,
      message: '行高跟随字号令牌，不用 leading-* 覆盖',
    },
  ];

  if (extname(file) === '.css') {
    for (const match of source.matchAll(/font-size:\s*([^;]+);/g)) {
      if (!match[1].trim().startsWith('var(--text-')) {
        const line = source.slice(0, match.index).split('\n').length;
        violations.push(
          `${relative(ROOT, file)}:${line}  CSS font-size 必须引用 --text-* 令牌，不写像素字面量（${match[0].trim()}）`,
        );
      }
    }
  } else {
    checks.push({
      pattern: /font-size:\s*\d+(?:\.\d+)?(?:px|rem|em)/g,
      message: '内联 font-size 必须引用 CHART_FONT 常量，不写像素字面量',
    });
  }

  for (const { pattern, message } of checks) {
    for (const match of source.matchAll(pattern)) {
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(`${relative(ROOT, file)}:${line}  ${message}（${match[0].trim()}）`);
    }
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) {
    console.error(`check-typography: ${args.error}`);
    console.error('用法：node scripts/check-typography.mjs [--help]');
    process.exit(2);
  }
  if (args.help) {
    console.log(HELP);
    return;
  }

  const violations = [];
  const css = readFileSync(CSS_FILE, 'utf8');
  const { reset, tokens: cssTokens } = parseCssTokens(css);
  if (!reset) {
    violations.push('src/index.css  缺少 --text-*: initial，Tailwind 默认字号仍可使用');
  }
  for (const key of TOKEN_KEYS) {
    if (cssTokens[key] === undefined) {
      violations.push(`src/index.css  缺少 --text-${key} 令牌`);
    } else if (cssTokens[key] < 12) {
      violations.push(`src/index.css  --text-${key} 为 ${cssTokens[key]}px，小于 12px 下限`);
    }
  }

  const typographySource = readFileSync(TYPOGRAPHY_FILE, 'utf8');
  const ts = parseTsTokens(typographySource);
  if (!ts) {
    violations.push('src/lib/typography.ts  未找到 TYPE_SCALE_PX 或 CHART_FONT 定义');
  } else {
    for (const key of TOKEN_KEYS) {
      if (ts.tokens[key] === undefined) {
        violations.push(`src/lib/typography.ts  TYPE_SCALE_PX 缺少 ${key}`);
      } else if (ts.tokens[key] < 12) {
        violations.push(`src/lib/typography.ts  TYPE_SCALE_PX.${key} 小于 12px`);
      } else if (cssTokens[key] !== undefined && ts.tokens[key] !== cssTokens[key]) {
        violations.push(
          `src/lib/typography.ts  TYPE_SCALE_PX.${key}=${ts.tokens[key]} 与 CSS --text-${key}=${cssTokens[key]} 不一致`,
        );
      }
    }
    for (const size of ts.literalChartSizes) {
      if (size < 12) {
        violations.push(`src/lib/typography.ts  CHART_FONT 字面量 ${size}px 小于 12px 下限`);
      }
    }
  }

  const files = walk(SRC);
  for (const file of files) {
    checkSourceFile(file, readFileSync(file, 'utf8'), violations);
  }

  if (violations.length > 0) {
    for (const item of violations) console.error(`check-typography: ${item}`);
    console.error(`check-typography: 发现 ${violations.length} 处违规`);
    process.exit(1);
  }

  const scale = TOKEN_KEYS.map((key) => `${key}=${cssTokens[key]}px`).join(' / ');
  console.log(`check-typography: 通过（扫描 ${files.length} 个文件；字号 ${scale}）`);
}

main();
