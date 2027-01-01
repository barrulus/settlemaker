import type { Building } from './types.js';
import type { BuiltRoom } from '../underground.js';
import { use, place, times, box, paint, dot } from './svg.js';

// Preserve the size of everyday objects when a desk or a bed appears in a larger room.
export function furnish(p: Building, r: BuiltRoom, fieldstone = false) {
  const { halfWidth: w, halfHeight: h, use: role } = r;
  const hall = Math.min(w, h);
  const top = 1 - h,
    left = 1 - w;
  const put = (id: string, x: number, y: number, d: number, a = 0) => use('s-' + id, x, y, d, a);
  const two = (draw: (i: number) => string) => draw(-1) + draw(1);
  const four = (id: string, d = 2) =>
    two((i) =>
      two((j) => {
        const inset = r.shape === 'octagon' ? Math.max(d * 0.6, hall * 0.31 + d * 0.3) : d * 0.55;
        return put(id, i * (w - inset), j * (h - inset), d, j === 1 ? 180 : 0);
      }),
    );
  const carpet = (d = hall * 1.51) => put('rug', 0, 0, d, w > h ? 90 : 0);
  const seats = (x: number, y: number, d = 3.2) =>
    put('table', x, y, d) +
    two((i) => two((j) => put('chair', x + i * d * 0.27, y + j * d * 0.34, d * 0.34, j === 1 ? 180 : 0)));
  const shelf = put('bookcase', left + 0.56, top - 0.25, 2.6);
  const boxes = (id = 'crates') => four(id, Math.min(3, hall * 0.91));
  // In a small house keep the central aisle clear for the two content sites.
  const table = fieldstone && p.kind === 'house'
    ? seats(0, -h * 0.61, Math.min(3.5, hall * 0.72))
    : seats(0, 0, Math.min(3.5, hall * 1.18));
  const ruined = p.ruined;
  const glow = (x: number, y: number, size: number) =>
    ruined || p.kind === 'crypt' ? '' : dot(x, y, size, paint('flame'));
  const fire = (x: number, y: number, d = 2) =>
    ruined || p.kind === 'crypt' ? '' : glow(x, y, d * 1.7) + put('brazier', x, y, d);
  const altar = put(ruined ? 'split-altar' : 'altar', 0, top + 0.7, Math.min(4, w * 1.38));
  const desks = put('desk', 0, 0, 2.8) + put('chair', 0, 1, 1.2, 180);
  const room = () => {
    switch (role) {
      case 'Courtyard':
        return '';
      case 'Nursery':
      case 'Abbot’s quarters':
      case 'Bedroom':
      case 'Guest room':
      case 'Private suite':
        return (
          put('rug', 0.65, 0.35, 3.2) +
          put('bed', left + 0.37, top + 0.63, 3.3) +
          put('chest', left + 0.35, h - 0.84, 1.92) +
          put('desk', w - 0.84, top + 0.65, 2.4, 90)
        );
      case 'Landing':
      case 'Entrance hall':
      case 'Reception':
      case 'Narthex':
      case 'Reception hall':
        return carpet() + put('bench', left - 0.41, 0, 2.64, 90);
      case 'Archives':
      case 'Library':
        return (
          two((i) => two((j) => put('bookcase', i * w * 0.48, j * (h - 0.82), Math.min(3.4, w * 0.94)))) +
          put('lectern', 0, 0, 3.3)
        );
      case 'Scriptorium':
        return two((i) => put('lectern', 0, i * h * 0.54, 4)) + shelf;
      case 'Counting office':
        return desks + shelf + put('chest', w - 1.34, h - 0.84, 2.26);
      case 'Study':
        return carpet() + desks + shelf + put('bookcase', w - 1.52, h - 0.68, 2.7);
      case 'Parlour':
      case 'Back room':
        return (
          carpet() +
          put('settee', role === 'Back room' ? -w * 0.4 : 0, top - 0.08, 3.45) +
          put('counter', 0, 0.33, 2.3) +
          two((i) => put('chair', i * 1.13, h - 0.78, 1.34, 180 + i * 25))
        );
      case 'Kitchen':
        return (
          box(-w, -h, 2 * w, 2 * h, paint('clay')) +
          glow(0, top, 2) +
          put('hearth', 0, top - 0.12, 2.6) +
          put('counter', 0, 0.73, 3.28) +
          put('stove', w - 0.83, 1, 2.15, 90) +
          put('barrel', left, top, 1.6) +
          put('firewood', left, h - 1, 1.82)
        );
      case 'Dining room':
      case 'Servants’ hall':
      case 'Refectory':
        return table + put('barrel', w - 0.73, h - 0.73, 1.33);
      case 'Drinking hall':
      case 'Taproom':
        return (
          two((i) => two((j) => seats(i * w * 0.5, j * h * 0.41, 3.32))) +
          put('counter', 0, top, 4.5) +
          two((i) => put('barrel', i * (w - 0.92), top, 1.54)) +
          put('hearth', left - 0.1, 0, 2.56, -90) +
          put('firewood', left - 0.12, 1.76, 1.32, 90)
        );

      case 'Assembly hall':
      case 'Banquet hall':
        return (
          carpet() +
          two((i) => two((j) => seats(i * w * 0.48, j * h * 0.4, 3.6))) +
          put('counter', 0, top, 4.5) +
          two((i) => put('barrel', i * (w - 1), top, 1.68))
        );
      case 'Great hall':
      case 'Throne room':
      case 'Sanctum':
        return (
          carpet() +
          four('column', 2.5) +
          two((i) => fire(i * 3, top + 1.5)) +
          put('chair', 0, top + 1, 2.7) +
          two((i) => put('standard', i * (w - 1.2), h * 0.19, 1.86)) +
          (w > 10 ? two((i) => two((j) => seats(i * 6, j * 2.2, 4))) : '')
        );
      case 'Organ loft':
      case 'Upper gallery':
      case 'Gallery':
        return two((i) => put('standard', i * w * 0.69, top, 1.84) + put('bench', i * w * 0.32, h - 0.7, 3));
      case 'Armoury':
      case 'Guard post':
      case 'Wardrobe':
        return two((i) =>
          put(role === 'Wardrobe' ? 'chest' : 'rack', 0, i * (h - 1.5), Math.min(2.6, w * 1.8)),
        );
      case 'Guardroom':
        return (
          table +
          two((i) => put('bench', 0, i * (h - 1.35), 3.8)) +
          two((i) =>
            fieldstone && r.shape === 'octagon'
              ? put('rack', i * (w - 1.9), top + 0.9, 2.66, i * 45)
              : put('rack', i * (w - 1.5), top + 0.5, 2.66),
          )
        );
      case 'Watchtower':
      case 'Stair tower':
        return two((i) => put('rack', i * 2.7, 2.11, 2.45, 180)) + fire(-2.7, -1.6);
      case 'Gatehouse':
      case 'Winch room':
        return fieldstone && h < 3.4
          ? put('winch', 0, 0, Math.min(2.12, h))
          : two((i) => put('winch', 0, i * (h - 2.35), 2.12));
      case 'Treasury':
      case 'Vault':
      case 'Strongroom':
        return boxes('chest') + two((i) => put('relic', i * w * 0.56, 0, 2));
      case 'Stables':
        return two((i) => put('bars', i * w * 0.62, 0, 3.2)) + put('sacks', 0, top, 2);
      case 'Storeroom':
        return boxes('crates');
      case 'Ringing chamber':
      case 'Belfry':
        return put('winch', 0, 0, 2.7);
      case 'Hopper floor':
        return two((i) => put('grain-bin', i * 3, 0, 3.6));
      case 'Cell block':
        return boxes('bars');
      case 'Nave':
      case 'Temple hall':
      case 'Abbey church':
      case 'Choir':
      case 'Transept':
        return (
          carpet() +
          two((i) =>
            times(Math.floor(h * 0.86), (j) =>
              put('pew', i * w * 0.55, top + 1 + j * 2.2, Math.min(4, w * 0.71)),
            ),
          ) +
          four('column', 1.6)
        );
      case 'Chancel':
      case 'Sanctuary':
      case 'Apse':
      case 'Chapel':
        return place(
          0,
          0,
          (ruined ? put('debris', 0, 0, 4) : carpet()) +
            altar +
            two((i) => fire(i * w * 0.63, 0.5, Math.min(2, w * 0.51))),
          1,
          role === 'Chapel' && p.kind === 'crypt' && r.y > p.height / 2 ? 180 : 0,
        );
      case 'Mausoleum':
      case 'Burial vault':
        return (
          four(ruined ? 'broken-tomb' : 'sarcophagus', fieldstone ? Math.min(4.5, hall * 0.86) : 5.25) +
          two((i) => fire(i * (w - 2.05), role === 'Mausoleum' ? 2.45 : 0))
        );
      case 'Ossuary':
        return four('ossuary', 4.5) + put('bones', 0, 1, 2.4);
      case 'Baptistry':
      case 'Crossing':
        return put('font', 0, 0, 3.6);
      case 'Vestry':
      case 'Chapter house':
        return table + shelf;
      case 'Bell tower':
        return put('relic', 0, 1.12, 2.2);
      case 'Infirmary':
      case 'Barracks':
      case 'Dormitory':
        return four('bed', 3.34);
      case 'Ore face':
        return put('pickaxe', -w + 3.5, fieldstone ? -2 : -1, 1.91, 16 * Math.sign(r.x - p.width / 2));
      case 'Hoist':
        return put('crates', -2, -2, 2.4) + fire(3, -2);
      case 'Forge':
        return (
          glow(0, top + 1, 6) +
          put('forge', 0, top + 1, 5) +
          put('anvil', -0.8, 0, 3.6) +
          put('rack', w - 1.63, 0, 3.2, 90) +
          boxes('barrel')
        );
      case 'Meal floor':
        return two((i) => put('sacks', i * 3, -4, 2.54)) + put('bench', -4, 3.4, 3.7);
      case 'Sales floor':
        return two((i) => put('produce', i * w * 0.51, 0, w * 0.72, 90)) + boxes();
      case 'Workshop':
      case 'Finishing room':
        return (
          put('workbench', 0, 0, Math.min(w * 1.25, fieldstone && p.kind === 'mine' ? 3.5 : 4.8)) +
          two((i) => put('crates', i * w * 0.56, top + 0.4, 2.7))
        );
      case 'Cask store':
      case 'Cellar':
        return (
          two((i) => two((j) => put('barrel', i * (w - 1.23), j * (h - 1.13), 2.18))) +
          put('barrel', 0, h - 1.11, 2.16)
        );
      case 'Fuel store':
        return boxes('firewood');
      case 'Grain bin':
        return put('grain-bin', 0, 0, 4.2);
      case 'Flour store':
      case 'Pantry':
        return two((i) => put('barrel', 0, i * (h - 0.92), 1.54));
      case 'Grain store':
        return hall < 1.6 ? two((i) => put('sacks', 0, i * (h - 1), 1.9)) : boxes('sacks');
      case 'Tool room':
      case 'Weighing room':
        return put('rack', 0, top, 2.6) + put('desk', 0, h - 1, 2.6);
      case 'Warehouse':
        return two((i) =>
          two((j) => times(3, (k) => put('crates', i * (w - 2 - 3 * k), j * h * 0.55, 3.32))),
        );
      case 'Loading bay':
      case 'Packing room':
      case 'Stockroom':
        return two((i) => put('crates', i * (w - 1.36), top + 0.6, 2.5));
      case 'Portico':
      case 'Colonnade':
      case 'Cloister':
      case 'Side aisle':
        return two((i) => put('column', i * (w - 1), i * (h - 1), 1.6));
      default:
        return '';
    }
  };
  return place(r.x, r.y, '<title>' + role + '</title>' + room());
}
