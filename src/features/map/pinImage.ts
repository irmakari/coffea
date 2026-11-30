import type { ImageRef } from 'expo-image';

import { personName } from '@/features/friends/friendsApi';

import type { MapCoffee, Spot } from './coffeeMap';

// What a spot's pin shows: the newest coffee there with a picture, else the
// newest coffee's drawing, and in its corner the face of whoever had it.
export type PinJob = {
  key: string;
  picture:
    | { kind: 'friend'; url: string; path: string }
    | { kind: 'own'; photoUrl: string; photoPath: string }
    | { kind: 'drawing'; drink: string };
  face: { name: string; avatarUrl: string | null; avatarPath: string | null };
};

function pictureOf(coffee: MapCoffee): PinJob['picture'] | null {
  if (coffee.stickerUrl && coffee.stickerPath)
    return { kind: 'friend', url: coffee.stickerUrl, path: coffee.stickerPath };
  if (coffee.photo) return { kind: 'own', photoUrl: coffee.photo.url, photoPath: coffee.photo.path };
  return null;
}

export function pinJob(spot: Spot): PinJob {
  const withPicture = spot.coffees.find((coffee) => pictureOf(coffee) !== null);
  const coffee = withPicture ?? spot.coffees[0];
  const picture = pictureOf(coffee) ?? { kind: 'drawing', drink: coffee.type ?? coffee.name };
  const { person } = coffee;
  const pictureKey =
    picture.kind === 'friend'
      ? picture.path
      : picture.kind === 'own'
        ? picture.photoPath
        : `drawing:${picture.drink.toLowerCase()}`;
  return {
    // A new avatar makes a new pin.
    key: `${pictureKey}|${person.id}|${person.avatarPath ?? ''}`,
    picture,
    face: { name: personName(person), avatarUrl: person.avatarUrl, avatarPath: person.avatarPath },
  };
}

// Pins made this launch, by job key. Null where one could not be made, so it
// is not tried again and the map keeps a plain marker there.
const made = new Map<string, ImageRef | null>();

export function madePin(key: string): ImageRef | null | undefined {
  return made.get(key);
}

export function notePin(key: string, image: ImageRef | null) {
  made.set(key, image);
}
