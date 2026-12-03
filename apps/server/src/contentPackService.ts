import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyContentPack,
  mergeContentPacks,
  type ContentPackApplyStats,
  type TotalRpgContentPack,
} from '@totalrpg/shared';
import { getPacksDir } from './config';

let cachedMergedPack: TotalRpgContentPack | null = null;
let loadedPackFiles: string[] = [];
let cachedStats: ContentPackApplyStats | null = null;

function resolvePacksDirectory(): string {
  return getPacksDir();
}

/** Seções que identificam um arquivo como Content Pack. */
export const VALID_PACK_SECTIONS: Array<keyof TotalRpgContentPack> = [
  'compendium',
  'rituals',
  'equipmentMods',
  'equipmentCurses',
  'origins',
  'classes',
  'trails',
  'insanityEffects',
  'nexProgression',
  'interludeDishes',
  'bestiary',
  'sceneTables',
  'fieldCraftingRules',
];

export function isValidContentPack(body: unknown): body is TotalRpgContentPack {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const obj = body as Record<string, unknown>;
  return VALID_PACK_SECTIONS.some((key) => {
    const val = obj[key];
    return val !== undefined && val !== null && typeof val === 'object';
  });
}

/** Arquivo antigo, de quando toda importação sobrescrevia o mesmo arquivo. */
const LEGACY_IMPORTED_FILE = 'imported.local.json';
const IMPORTED_FILE_PREFIX = 'imported-';
const IMPORTED_FILE_SUFFIX = '.local.json';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    // remove os acentos (marcas combinantes U+0300–U+036F)
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * Nome de arquivo estável por pack: reimportar o mesmo pack substitui só ele,
 * e packs diferentes (livro base, suplemento) ficam em arquivos separados.
 */
export function getImportedPackFileName(pack: TotalRpgContentPack): string {
  const nameSlug = pack.name ? slugify(pack.name) : '';
  const id =
    nameSlug ||
    'sem-nome-' +
      crypto.createHash('sha1').update(JSON.stringify(pack)).digest('hex').slice(0, 10);
  return `${IMPORTED_FILE_PREFIX}${id}${IMPORTED_FILE_SUFFIX}`;
}

function readPackName(fullPath: string): string | undefined {
  try {
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as TotalRpgContentPack;
    return typeof parsed?.name === 'string' ? parsed.name : undefined;
  } catch {
    return undefined;
  }
}

export function loadLocalContentPacks(): ContentPackApplyStats | null {
  const packsDir = resolvePacksDirectory();

  if (!fs.existsSync(packsDir)) {
    cachedMergedPack = null;
    loadedPackFiles = [];
    cachedStats = null;
    console.log(
      'ℹ️ Nenhum Content Pack local encontrado em data/packs — executando em modo base (BYOC).'
    );
    return null;
  }

  const files = fs
    .readdirSync(packsDir)
    .filter((file) => file.endsWith('.json') && !file.endsWith('.example.json'))
    .sort((a, b) => a.localeCompare(b));

  const parsedPacks: TotalRpgContentPack[] = [];
  const validFiles: string[] = [];

  for (const file of files) {
    try {
      const fullPath = path.join(packsDir, file);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const parsed = JSON.parse(raw) as TotalRpgContentPack;
      if (isValidContentPack(parsed)) {
        parsedPacks.push(parsed);
        validFiles.push(file);
      }
    } catch (err) {
      console.error(`⚠️ Falha ao carregar Content Pack "${file}":`, err);
    }
  }

  if (parsedPacks.length === 0) {
    cachedMergedPack = null;
    loadedPackFiles = [];
    cachedStats = null;
    console.log(
      'ℹ️ Nenhum Content Pack local encontrado em data/packs — executando em modo base (BYOC).'
    );
    return null;
  }

  const merged = mergeContentPacks(parsedPacks);
  const stats = applyContentPack(merged);

  cachedMergedPack = merged;
  loadedPackFiles = validFiles;
  cachedStats = stats;

  console.log(
    `📦 Content Pack local carregado (${validFiles.length} arquivo${validFiles.length > 1 ? 's' : ''}, ${stats.totalApplied} descrições aplicadas)`
  );

  return stats;
}

export function saveImportedContentPack(
  pack: TotalRpgContentPack
): ContentPackApplyStats | null {
  const packsDir = resolvePacksDirectory();
  fs.mkdirSync(packsDir, { recursive: true });

  const fileName = getImportedPackFileName(pack);
  const targetFile = path.join(packsDir, fileName);
  fs.writeFileSync(targetFile, JSON.stringify(pack, null, 2), 'utf8');

  // O arquivo antigo (imported.local.json) só é removido quando contém este mesmo pack;
  // se for outro pack, continua carregado junto com o novo.
  const legacyFile = path.join(packsDir, LEGACY_IMPORTED_FILE);
  if (fs.existsSync(legacyFile)) {
    const legacyName = readPackName(legacyFile);
    if (legacyName && pack.name && slugify(legacyName) === slugify(pack.name)) {
      fs.unlinkSync(legacyFile);
    }
  }

  return loadLocalContentPacks();
}

export function getLoadedContentPackState(): {
  loaded: boolean;
  files: string[];
  stats: ContentPackApplyStats | null;
  pack: TotalRpgContentPack | null;
} {
  return {
    loaded: loadedPackFiles.length > 0 && cachedMergedPack !== null,
    files: [...loadedPackFiles],
    stats: cachedStats,
    pack: cachedMergedPack,
  };
}
