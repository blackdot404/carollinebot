export interface JikanRawCharacter {
    mal_id: number;
    url?: string | null;
    name?: string | null;
    name_kanji?: string | null;
    favorites?: number | null;
    about?: string | null;
    images?: {
        jpg?: { image_url?: string | null };
        webp?: { image_url?: string | null };
    } | null;
    anime?: Array<{ anime?: { title?: string | null } | null }> | null;
    manga?: Array<{ manga?: { title?: string | null } | null }> | null;
}

export interface JikanCharacter {
    malId: number;
    name: string;
    nameKanji: string | null;
    url: string | null;
    imageUrl: string | null;
    favorites: number;
    about: string | null;
    seriesTitle: string | null;
}

const JIKAN_RANDOM_CHARACTER_URL =
    'https://jikan.aarecords.tech/v4/random/characters';
const REQUEST_TIMEOUT_MS = 8000;
const RATE_LIMIT_RETRY_DELAY_MS = 1100;
const MAX_ABOUT_LENGTH = 240;

function truncateText(text: string | null | undefined, maxLength: number): string | null {
    if (!text) return null;
    const cleaned = text.replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    if (cleaned.length <= maxLength) return cleaned;
    return `${cleaned.slice(0, maxLength - 3).trimEnd()}...`;
}

export function normalizeJikanCharacter(raw: JikanRawCharacter): JikanCharacter {
    if (!raw || typeof raw.mal_id !== 'number') {
        throw new Error('Resposta inválida da Jikan API: mal_id ausente.');
    }

    const imageUrl =
        raw.images?.jpg?.image_url ?? raw.images?.webp?.image_url ?? null;
    const seriesTitle =
        raw.anime?.[0]?.anime?.title ?? raw.manga?.[0]?.manga?.title ?? null;

    return {
        malId: raw.mal_id,
        name: raw.name?.trim() || `Personagem #${raw.mal_id}`,
        nameKanji: raw.name_kanji?.trim() || null,
        url: raw.url ?? null,
        imageUrl,
        favorites: typeof raw.favorites === 'number' && raw.favorites >= 0 ? raw.favorites : 0,
        about: truncateText(raw.about, MAX_ABOUT_LENGTH),
        seriesTitle: seriesTitle?.trim() || null,
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchRandomCharacter(): Promise<JikanCharacter> {
    for (let attempt = 0; attempt < 2; attempt++) {
        const url = `${JIKAN_RANDOM_CHARACTER_URL}?_=${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const response = await fetch(url, {
            headers: {
                Accept: 'application/json',
                'Cache-Control': 'no-cache',
            },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (response.status === 429 && attempt === 0) {
            await sleep(RATE_LIMIT_RETRY_DELAY_MS);
            continue;
        }

        if (!response.ok) {
            throw new Error(`Jikan API retornou status HTTP ${response.status}.`);
        }

        const payload = (await response.json()) as { data?: JikanRawCharacter };
        if (!payload?.data) {
            throw new Error('Resposta da Jikan API não contém o campo data.');
        }

        return normalizeJikanCharacter(payload.data);
    }

    throw new Error('Jikan API atingiu o limite de requisições (HTTP 429).');
}
