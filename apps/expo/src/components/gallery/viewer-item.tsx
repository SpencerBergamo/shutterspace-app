import { GlassSurface, liquidGlassEnabled } from "@/src/components/Camera/camera-control-button";
import VideoPlaybackControls from "@/src/components/Camera/video-playback-controls";
import PlatformIcon from "@/src/components/PlatformIcon/platform-icon";
import { usePlayerPlayback } from "@/src/components/Camera/use-playback";
import { useViewerChrome } from "@/src/components/media-viewer/viewer-chrome";
import useMediaDelivery from "@/src/hooks/media/use-media-delivery";
import {
    invalidateDeliveryEntry,
    peekDeliveryEntry,
    videoPlaybackKey,
} from "@/src/lib/mediaDeliveryCache";
import { viewerRendition } from "@/src/lib/viewerRendition";
import { Media } from "@shutterspace/backend/types/Media";
import { useEventListener } from "expo";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView, type PlayerError } from "expo-video";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
    ActivityIndicator,
    Pressable,
    StyleSheet,
    View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
    FadeIn,
    FadeOut,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { clampTranslate, contentPointAt, translateToHold } from "./zoom-transform";

const DOUBLE_TAP_SCALE = 2;

interface ViewerItemProps {
    media: Media;
    isViewable: boolean;
    width: number;
    height: number;
    onZoomChange?: (isZoomed: boolean) => void;
    /** A pinch began: the viewer hides its chrome as soon as zooming starts. */
    onZoomStart?: () => void;
    /** Single tap (after ruling out a double tap): toggles the viewer's chrome. */
    onTap?: () => void;
}

export function ViewerItem({
    media,
    isViewable,
    width,
    height,
    onZoomChange,
    onZoomStart,
    onTap,
}: ViewerItemProps) {
    const { variant, previewWithThumbnail } = viewerRendition(media);
    const { thumbnail, imageCacheKey, requesting, requestingVideo, requestVideo, handleImageError } =
        useMediaDelivery({ media, variant });
    const { thumbnail: preview, imageCacheKey: previewCacheKey } = useMediaDelivery({
        media: previewWithThumbnail ? media : undefined,
    });

    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    // Set while two fingers are down: the scale to multiply the pinch's by, and the
    // content point held under the fingers.
    const pinching = useSharedValue(false);
    const pinchBaseScale = useSharedValue(1);
    const pinchPointX = useSharedValue(0);
    const pinchPointY = useSharedValue(0);

    const notifyZoom = useCallback(
        (zoomed: boolean) => {
            onZoomChange?.(zoomed);
        },
        [onZoomChange],
    );

    const notifyZoomStart = useCallback(() => onZoomStart?.(), [onZoomStart]);
    const notifyTap = useCallback(() => onTap?.(), [onTap]);

    // Shared values use .get()/.set() rather than `.value` so the React Compiler
    // (react-hooks/immutability) doesn't treat them as mutated hook values.
    useEffect(() => {
        if (!isViewable) {
            scale.set(withTiming(1, { duration: 200 }));
            savedScale.set(1);
            translateX.set(withTiming(0, { duration: 200 }));
            translateY.set(withTiming(0, { duration: 200 }));
            notifyZoom(false);
        }
    }, [isViewable, notifyZoom, scale, savedScale, translateX, translateY]);

    const pinchGesture = Gesture.Pinch()
        .onStart(() => {
            runOnJS(notifyZoomStart)();
        })
        .onUpdate((event) => {
            // iOS keeps the pinch alive after one finger lifts, with the focal point
            // jumping to the other: hold still, and re-anchor if a second one returns.
            if (event.numberOfPointers < 2) {
                pinching.set(false);
                savedScale.set(scale.get());
                return;
            }
            if (!pinching.get()) {
                pinching.set(true);
                pinchBaseScale.set(scale.get() / event.scale);
                pinchPointX.set(contentPointAt(event.focalX, translateX.get(), scale.get(), width));
                pinchPointY.set(contentPointAt(event.focalY, translateY.get(), scale.get(), height));
            }
            const zoom = pinchBaseScale.get() * event.scale;
            scale.set(zoom);
            translateX.set(translateToHold(pinchPointX.get(), event.focalX, zoom, width));
            translateY.set(translateToHold(pinchPointY.get(), event.focalY, zoom, height));
        })
        .onEnd(() => {
            pinching.set(false);
            if (scale.get() < 1) {
                scale.set(withTiming(1));
                savedScale.set(1);
                translateX.set(withTiming(0));
                translateY.set(withTiming(0));
                runOnJS(notifyZoom)(false);
            } else {
                savedScale.set(scale.get());
                runOnJS(notifyZoom)(scale.get() > 1);
            }
        });

    const panGesture = Gesture.Pan()
        .maxPointers(1)
        .manualActivation(true)
        .onTouchesMove((_event, manager) => {
            if (savedScale.get() > 1) {
                manager.activate();
            } else {
                manager.fail();
            }
        })
        // Per-event deltas, so a pinch that moves the content mid-pan doesn't make it jump.
        .onChange((event) => {
            const zoom = savedScale.get();
            if (zoom <= 1 || pinching.get()) return;
            translateX.set(clampTranslate(translateX.get() + event.changeX, zoom, width));
            translateY.set(clampTranslate(translateY.get() + event.changeY, zoom, height));
        });

    const doubleTapGesture = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd((event) => {
            if (savedScale.get() > 1) {
                scale.set(withTiming(1));
                savedScale.set(1);
                translateX.set(withTiming(0));
                translateY.set(withTiming(0));
                runOnJS(notifyZoom)(false);
            } else {
                const pointX = contentPointAt(event.x, translateX.get(), scale.get(), width);
                const pointY = contentPointAt(event.y, translateY.get(), scale.get(), height);
                scale.set(withTiming(DOUBLE_TAP_SCALE));
                savedScale.set(DOUBLE_TAP_SCALE);
                translateX.set(withTiming(translateToHold(pointX, event.x, DOUBLE_TAP_SCALE, width)));
                translateY.set(withTiming(translateToHold(pointY, event.y, DOUBLE_TAP_SCALE, height)));
                runOnJS(notifyZoom)(true);
            }
        });

    const singleTapGesture = Gesture.Tap()
        .numberOfTaps(1)
        .onEnd(() => {
            runOnJS(notifyTap)();
        });

    const composedGesture = Gesture.Race(
        // Exclusive: a single tap only fires once a double tap has been ruled out.
        Gesture.Exclusive(doubleTapGesture, singleTapGesture),
        Gesture.Simultaneous(pinchGesture, panGesture),
    );

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.get() },
            { translateY: translateY.get() },
            { scale: scale.get() },
        ],
    }));

    if (thumbnail === null && !preview) {
        return (
            <View style={[styles.container, { width, height }]}>
                <Image
                    source="sf:exclamationmark.circle"
                    style={styles.errorIcon}
                    tintColor="white"
                />
            </View>
        );
    }

    const poster = (
        <GestureDetector gesture={composedGesture}>
            {/* The detector stays on an untransformed view so touch coordinates don't move with the zoom. */}
            <View collapsable={false} style={{ width, height }}>
                <Animated.View style={[{ width, height, justifyContent: "center", alignItems: "center" }, animatedStyle]}>
                    {thumbnail || preview ? (
                        <Image
                            source={thumbnail ? { uri: thumbnail, cacheKey: imageCacheKey } : undefined}
                            placeholder={preview ? { uri: preview, cacheKey: previewCacheKey } : undefined}
                            placeholderContentFit="contain"
                            style={{ width, height }}
                            contentFit="contain"
                            cachePolicy="memory-disk"
                            recyclingKey={media._id}
                            transition={0}
                            onError={() => {
                                void handleImageError();
                            }}
                        />
                    ) : media.identifier.type === "video" ? null : (
                        // Videos show loading only in the play button, which sits right on top of this.
                        <ActivityIndicator testID="viewer-poster-loading" size="large" color="white" />
                    )}
                </Animated.View>
            </View>
        </GestureDetector>
    );

    if (media.identifier.type === "video") {
        return (
            <ViewerVideo
                media={media}
                thumbnail={thumbnail ?? undefined}
                imageCacheKey={imageCacheKey}
                isViewable={isViewable}
                width={width}
                height={height}
                requestVideo={requestVideo}
                requestingVideo={requestingVideo}
                poster={poster}
            />
        );
    }

    return (
        <View style={[styles.container, { width, height }]}>
            {poster}

            {requesting && !thumbnail && !preview ? (
                <ActivityIndicator
                    style={StyleSheet.absoluteFill}
                    size="large"
                    color="white"
                />
            ) : null}
        </View>
    );
}

/** Seconds before a signed URL's expiry at which a load error is treated as an expired signature. */
const EXPIRY_SKEW_MS = 30_000;

/**
 * expo-video only exposes `PlayerError.message`, so match the common auth failures:
 * HTTP 401/403 (Android/ExoPlayer: "Response code: 403"), CoreMedia -12660 (iOS HTTP 403)
 * and NSURLErrorUserAuthenticationRequired (-1013).
 */
function isAuthPlaybackError(error: PlayerError | undefined): boolean {
    if (!error?.message) return false;
    return /\b40[13]\b|unauthori[sz]ed|forbidden|-12660\b|-1013\b/i.test(error.message);
}

interface ViewerVideoProps {
    media: Media;
    thumbnail: string | undefined;
    /** expo-image cache key for the viewer-size still (distinct from the grid's). */
    imageCacheKey: string | undefined;
    isViewable: boolean;
    width: number;
    height: number;
    requestVideo: () => Promise<string | undefined>;
    requestingVideo: boolean;
    /** Zoomable thumbnail shown until the user taps play. */
    poster: ReactNode;
}

/**
 * Full-screen video item. The player starts with no source so nothing (and no
 * Stream minutes) is loaded until the user taps play; `useVideoPlayer` releases
 * the native player when the item unmounts.
 */
function ViewerVideo({
    media,
    thumbnail,
    imageCacheKey,
    isViewable,
    width,
    height,
    requestVideo,
    requestingVideo,
    poster,
}: ViewerVideoProps) {
    const player = useVideoPlayer(null, (p) => {
        p.loop = false;
    });
    const playback = usePlayerPlayback(player);
    const chrome = useViewerChrome();
    const insets = useSafeAreaInsets();

    const [started, setStarted] = useState(false);
    const [hasFirstFrame, setHasFirstFrame] = useState(false);
    /** The player is loading its source or buffering mid-play. */
    const [buffering, setBuffering] = useState(false);

    const mountedRef = useRef(true);
    const isViewableRef = useRef(isViewable);
    const retriedRef = useRef(false);
    const urlExpiresAtRef = useRef<number | undefined>(undefined);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // Only the active page may play: pause as soon as the item is swiped away.
    useEffect(() => {
        isViewableRef.current = isViewable;
        if (!isViewable) player.pause();
    }, [isViewable, player]);

    // Playing hides all the chrome (see `playAndHide`); stopping (pause, end, or
    // swiping away) brings it all back, even if the user had hidden it.
    const setChromeVisible = chrome?.setVisible;
    const wasPlayingRef = useRef(false);
    useEffect(() => {
        if (wasPlayingRef.current && !playback.playing) setChromeVisible?.(true);
        wasPlayingRef.current = playback.playing;
    }, [playback.playing, setChromeVisible]);

    /**
     * Play and get out of the way. Hiding happens here, on the user's play, not on
     * every `playing` change: resuming after a scrub must leave the controls up.
     */
    const { play: playbackPlay } = playback;
    const playAndHide = useCallback(() => {
        playbackPlay();
        setChromeVisible?.(false);
    }, [playbackPlay, setChromeVisible]);

    const load = useCallback(
        async (refresh: boolean) => {
            const key = videoPlaybackKey(media._id);
            if (refresh) await invalidateDeliveryEntry(key, "video_playback");

            const url = await requestVideo();
            if (!mountedRef.current) return;
            if (!url) {
                setStarted(false);
                return;
            }

            urlExpiresAtRef.current = peekDeliveryEntry(key, "video_playback")?.expiresAt;
            setHasFirstFrame(false);
            await player.replaceAsync({ uri: url });
            if (mountedRef.current && isViewableRef.current) {
                player.play();
                setChromeVisible?.(false);
            }
        },
        [media._id, player, requestVideo, setChromeVisible],
    );

    const handlePlay = useCallback(() => {
        retriedRef.current = false;
        setStarted(true);
        load(false).catch((e) => {
            console.error("Video playback error:", e);
            if (mountedRef.current) setStarted(false);
        });
    }, [load]);

    useEventListener(player, "statusChange", ({ status, error }) => {
        setBuffering(status === "loading");
        if (status !== "error") return;

        const expiresAt = urlExpiresAtRef.current;
        const expired = expiresAt !== undefined && Date.now() >= expiresAt - EXPIRY_SKEW_MS;
        if (!retriedRef.current && (isAuthPlaybackError(error) || expired)) {
            // Signed manifest likely expired: drop the cached URL, fetch a new one and retry once.
            retriedRef.current = true;
            load(true).catch((e) => {
                console.error("Video playback retry failed:", e);
                if (mountedRef.current) setStarted(false);
            });
            return;
        }

        console.error("Video playback error:", error?.message);
        setStarted(false);
    });

    if (!started) {
        return (
            <View style={[styles.container, { width, height }]}>
                {poster}

                <View style={styles.playButtonPosition} pointerEvents="box-none">
                    <CenterPlaybackButton
                        state={requestingVideo ? "loading" : "play"}
                        onPress={handlePlay}
                        testID="viewer-play"
                    />
                </View>
            </View>
        );
    }

    const controlsVisible = isViewable && (chrome?.visible ?? true);
    /** Playback isn't available yet: no first frame, or the player is loading/buffering. */
    const loading = isViewable && (!hasFirstFrame || buffering);
    // Shown with the rest of the chrome, so it sits right above the bottom actions
    // (just above the home indicator outside the viewer, or before they've measured).
    const controlsBottom =
        chrome && chrome.actionsHeight > 0 ? chrome.actionsHeight + 8 : insets.bottom + 12;
    const toggleChrome = Gesture.Tap()
        .runOnJS(true)
        .onEnd(() => chrome?.toggle());

    return (
        <View style={[styles.container, { width, height }]}>
            <GestureDetector gesture={toggleChrome}>
                <View collapsable={false}>
                    <VideoView
                        player={player}
                        style={{ width, height }}
                        contentFit="contain"
                        nativeControls={false}
                        onFirstFrameRender={() => setHasFirstFrame(true)}
                    />
                </View>
            </GestureDetector>

            {!hasFirstFrame ? (
                <View style={styles.posterOverlay} pointerEvents="none">
                    {thumbnail ? (
                        <Image
                            source={{ uri: thumbnail, cacheKey: imageCacheKey }}
                            style={{ width, height }}
                            contentFit="contain"
                            cachePolicy="memory-disk"
                            recyclingKey={media._id}
                            transition={0}
                        />
                    ) : null}
                </View>
            ) : null}

            {/* Loading shows even with the chrome hidden; play/pause follows the chrome. */}
            {loading || controlsVisible ? (
                <Animated.View
                    entering={FadeIn.duration(180)}
                    exiting={FadeOut.duration(180)}
                    style={styles.playButtonPosition}
                    pointerEvents="box-none"
                >
                    <CenterPlaybackButton
                        state={loading ? "loading" : playback.playing ? "pause" : "play"}
                        onPress={playback.playing ? playback.pause : playAndHide}
                        testID="viewer-play-pause"
                    />
                </Animated.View>
            ) : null}

            {controlsVisible ? (
                <Animated.View
                    entering={FadeIn.duration(180)}
                    exiting={FadeOut.duration(180)}
                    style={[styles.videoControls, { bottom: controlsBottom }]}
                    testID="viewer-video-controls"
                >
                    {/* Play/pause lives in the centre; the bar is just for scrubbing. */}
                    <VideoPlaybackControls playback={playback} showPlayButton={false} />
                </Animated.View>
            ) : null}
        </View>
    );
}

export const CENTER_BUTTON_SIZE = 64;

interface CenterPlaybackButtonProps {
    state: "play" | "pause" | "loading";
    onPress: () => void;
    testID?: string;
}

/**
 * The viewer's centred play/pause: Liquid Glass on iOS 26+, a translucent circle
 * elsewhere (SF Symbols on iOS, Material icons on Android). Shows a spinner, and
 * ignores taps, while the video can't play yet.
 */
function CenterPlaybackButton({ state, onPress, testID }: CenterPlaybackButtonProps) {
    const loading = state === "loading";
    return (
        <Pressable
            onPress={onPress}
            disabled={loading}
            testID={testID}
            accessibilityRole="button"
            accessibilityLabel={loading ? "Loading video" : state === "pause" ? "Pause video" : "Play video"}
            accessibilityState={{ busy: loading, disabled: loading }}
            hitSlop={8}
            // Glass handles its own press feedback when interactive.
            style={({ pressed }) => !liquidGlassEnabled && pressed && styles.centerButtonPressed}
        >
            <GlassSurface style={styles.centerButton} interactive={!loading}>
                {loading ? (
                    <ActivityIndicator testID={testID ? `${testID}-loading` : undefined} color="white" />
                ) : (
                    <PlatformIcon name={state} size={28} color="white" />
                )}
            </GlassSurface>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    centerButton: {
        width: CENTER_BUTTON_SIZE,
        height: CENTER_BUTTON_SIZE,
        borderRadius: CENTER_BUTTON_SIZE / 2,
        justifyContent: "center",
        alignItems: "center",
    },
    centerButtonPressed: {
        opacity: 0.7,
    },
    container: {
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#000",
    },
    posterOverlay: {
        ...StyleSheet.absoluteFill,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#000",
    },
    playButtonPosition: {
        ...StyleSheet.absoluteFill,
        justifyContent: "center",
        alignItems: "center",
    },
    videoControls: {
        position: "absolute",
        left: 16,
        right: 16,
    },
    errorIcon: {
        width: 32,
        height: 32,
    },
});
