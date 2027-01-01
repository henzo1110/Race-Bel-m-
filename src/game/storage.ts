import { CAR_ORDER, createDefaultUpgrades, createDefaultVisual } from './catalog';
import { CarId, OwnedCarData, PlayerSave, WheelStyle } from './types';

const STORAGE_KEY = 'reta_classica_br_save_v2';

export function createInitialSave(): PlayerSave {
  return {
    money: 1800,
    selectedCarId: 'fusca',
    ownedCars: {
      fusca: {
        visual: createDefaultVisual('fusca'),
        upgrades: createDefaultUpgrades(),
        best201: null,
        best402: null,
      },
    },
    selectedDistance: 201,
    selectedTier: 0,
    maxUnlockedTier: 0,
    bestReactionMs: null,
    wins: 0,
    races: 0,
    muted: false,
  };
}

export function loadSave(): PlayerSave {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) || window.localStorage.getItem('reta_classica_br_save_v1');
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<PlayerSave> & { ownedCars?: Record<string, OwnedCarData> };
    const base = createInitialSave();

    const mapWheel = (w: string | undefined): WheelStyle => {
      if (w === 'bbs') return 'bbs_lm';
      if (w === 'spoke') return 'work_meister';
      if (w === 'weld') return 'te37';
      if (w === 'te37' || w === 'bbs_lm' || w === 'work_meister' || w === 'enkei_rpf1' || w === 'rotiform' || w === 'stock') {
        return w;
      }
      return 'stock';
    };

    // Safely migrate legacy car IDs (chevette -> uno, maverick -> chrysler) and wheel IDs
    const cleanOwned: Partial<Record<CarId, OwnedCarData>> = { ...base.ownedCars };
    if (parsed.ownedCars) {
      Object.entries(parsed.ownedCars).forEach(([k, val]) => {
        const mapped: CarId = k === 'chevette' ? 'uno' : k === 'maverick' ? 'chrysler' : (k as CarId);
        if (CAR_ORDER.includes(mapped) && val && val.visual && val.upgrades) {
          cleanOwned[mapped] = {
            ...val,
            visual: {
              ...createDefaultVisual(mapped),
              ...val.visual,
              wheel: mapWheel(val.visual.wheel),
            },
          };
        }
      });
    }

    const rawSel = String(parsed.selectedCarId ?? 'fusca');
    const mappedSel: CarId = rawSel === 'chevette' ? 'uno' : rawSel === 'maverick' ? 'chrysler' : (rawSel as CarId);
    const selectedCarId: CarId = CAR_ORDER.includes(mappedSel) && cleanOwned[mappedSel] ? mappedSel : 'fusca';

    return {
      ...base,
      ...parsed,
      selectedCarId,
      ownedCars: cleanOwned,
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(save: PlayerSave): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors
  }
}
