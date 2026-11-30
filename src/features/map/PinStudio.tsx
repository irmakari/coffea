import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { CupMark, Text } from '@/components/ui';
import { StickerImage } from '@/features/entries/StickerReveal';
import { useSticker } from '@/features/entries/sticker';
import { palette } from '@/theme';

import { madePin, notePin, type PinJob } from './pinImage';

// The map gives every pin a 50 point frame and no way to change it, so the
// picture is drawn smaller inside it, with the rest left clear.
const FRAME = 50;
const DISC = 42;
const BADGE = 18;
// Past this, a picture that has not loaded is captured without it.
const PATIENCE_MS = 8000;

// The face in the pin's corner: a photo, or an initial on tan.
function Badge({ face, onReady }: { face: PinJob['face']; onReady: () => void }) {
  const initial = face.name.trim().replace(/^@/, '').charAt(0).toLocaleUpperCase();
  useEffect(() => {
    if (!face.avatarUrl) onReady();
  }, [face.avatarUrl, onReady]);
  return (
    <View style={styles.badge}>
      {face.avatarUrl ? (
        <Image
          source={face.avatarPath ? { uri: face.avatarUrl, cacheKey: face.avatarPath } : { uri: face.avatarUrl }}
          contentFit="cover"
          style={StyleSheet.absoluteFill}
          onLoad={onReady}
          onError={onReady}
        />
      ) : (
        <Text maxFontSizeMultiplier={1} style={styles.initial}>
          {initial}
        </Text>
      )}
    </View>
  );
}

// The picture itself: a cut-out cup with a white edge, a round photo where
// no cup could be cut from it, or the drawing of the drink on a white disc.
function Picture({ job, onReady }: { job: PinJob; onReady: () => void }) {
  const own = job.picture.kind === 'own' ? job.picture : null;
  // Undefined while being cut out, null where none can be made.
  const cutOut = useSticker(own?.photoUrl ?? null, own?.photoPath ?? null);
  const drawing = job.picture.kind === 'drawing';
  useEffect(() => {
    if (drawing) onReady();
  }, [drawing, onReady]);

  if (job.picture.kind === 'drawing') {
    return (
      <View style={styles.disc}>
        <CupMark drink={job.picture.drink} size={DISC - 4} tan />
      </View>
    );
  }
  if (own && cutOut === undefined) return null;
  const sticker = job.picture.kind === 'friend' ? job.picture.url : cutOut;
  if (sticker) {
    return (
      <View style={styles.sticker}>
        <StickerImage uri={sticker} edge />
        {/* Unseen; tells when the picture is in. */}
        <Image source={{ uri: sticker }} style={styles.probe} onLoad={onReady} onError={onReady} />
      </View>
    );
  }
  return (
    <View style={styles.disc}>
      <Image
        source={{ uri: own?.photoUrl ?? '' }}
        contentFit="cover"
        style={styles.photo}
        onLoad={onReady}
        onError={onReady}
      />
    </View>
  );
}

function Capture({ job, onDone }: { job: PinJob; onDone: () => void }) {
  const view = useRef<View>(null);
  const [pictureReady, setPictureReady] = useState(false);
  const [badgeReady, setBadgeReady] = useState(false);
  const [tooLong, setTooLong] = useState(false);
  const ready = (pictureReady && badgeReady) || tooLong;
  const markPicture = useCallback(() => setPictureReady(true), []);
  const markBadge = useCallback(() => setBadgeReady(true), []);

  useEffect(() => {
    const timer = setTimeout(() => setTooLong(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    let current = true;
    // A frame later, so what just loaded has been drawn.
    const frame = requestAnimationFrame(async () => {
      try {
        const uri = await captureRef(view, { format: 'png', result: 'tmpfile' });
        notePin(job.key, await Image.loadAsync(uri));
      } catch (error) {
        console.warn('[coffee map] pin capture failed', job.key, error);
        notePin(job.key, null);
      }
      if (current) onDone();
    });
    return () => {
      current = false;
      cancelAnimationFrame(frame);
    };
  }, [ready, job.key, onDone]);

  return (
    <View ref={view} collapsable={false} style={styles.frame}>
      <Picture job={job} onReady={markPicture} />
      <Badge face={job.face} onReady={markBadge} />
    </View>
  );
}

// Makes the pictures for the map's pins. It has to draw them on screen to
// capture them, so it sits under the map, which covers it.
export function PinStudio({ jobs, onMade }: { jobs: PinJob[]; onMade: () => void }) {
  const waiting = jobs.filter(
    (job, index) => madePin(job.key) === undefined && jobs.findIndex((other) => other.key === job.key) === index,
  );
  if (waiting.length === 0) return null;
  return (
    <View pointerEvents="none" style={styles.studio}>
      {waiting.map((job) => (
        <Capture key={job.key} job={job} onDone={onMade} />
      ))}
    </View>
  );
}

// Fixed colours: a pin looks the same whatever the theme.
const styles = StyleSheet.create({
  // Well inside the screen, under the map.
  studio: {
    position: 'absolute',
    top: 100,
    left: 100,
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: FRAME * 4,
  },
  frame: {
    width: FRAME,
    height: FRAME,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.softWhite,
    overflow: 'hidden',
  },
  photo: {
    width: DISC - 4,
    height: DISC - 4,
    borderRadius: (DISC - 4) / 2,
  },
  sticker: {
    width: DISC,
    height: DISC,
  },
  probe: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  // Its corner, overlapping the edge of the picture.
  badge: {
    position: 'absolute',
    right: (FRAME - DISC) / 2 - 4,
    bottom: (FRAME - DISC) / 2 - 4,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 1.5,
    borderColor: palette.softWhite,
    backgroundColor: palette.latte,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initial: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '700',
    color: palette.espresso,
  },
});
