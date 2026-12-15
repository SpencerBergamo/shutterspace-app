import { useAppTheme } from "@/src/context/AppThemeContext";
import type { CameraType } from "expo-camera";
import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";

const EDGE_MARK_LENGTH = 32;
const EDGE_MARK_THICKNESS = 3;

export type MockCameraEvent = { id: number; label: string; at: Date };

type SimulatorProps = {
   variant: "simulator";
   facing: CameraType;
   flashEnabled: boolean;
   isRecording: boolean;
   /** Most recent first. */
   events: MockCameraEvent[];
   /** Increment to play the shutter flash animation. */
   shutterCount: number;
};

type CameraPlaceholderProps =
   | SimulatorProps
   | { variant: "permission"; onRequestPermission: () => void };

function formatTime(date: Date) {
   return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function SimulatorPreview({ facing, flashEnabled, isRecording, events, shutterCount }: SimulatorProps) {
   const shutterOpacity = useRef(new Animated.Value(0)).current;

   useEffect(() => {
      if (shutterCount === 0) return;
      shutterOpacity.setValue(flashEnabled ? 1 : 0.6);
      Animated.timing(shutterOpacity, {
         toValue: 0,
         duration: 300,
         useNativeDriver: true,
      }).start();
      // Only replay on a new capture, not when flash toggles.
      // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [shutterCount]);

   return (
      <View style={[styles.fill, styles.centered, { backgroundColor: "#1a1a1a" }]}>
         {/* Flush with each edge of the preview area, so you can check the camera fills the screen. */}
         {/*
           Each mark sits in its own full-bleed layer and is aligned with flexbox, so the
           parent's padding can't skew percentage offsets.
         */}
         {(["top", "bottom", "left", "right"] as const).map((edge) => (
            <View key={edge} pointerEvents="none" style={[styles.fill, styles[`${edge}Layer`]]}>
               <View
                  style={[
                     styles.edgeMark,
                     edge === "top" || edge === "bottom" ? styles.horizontalMark : styles.verticalMark,
                     isRecording && styles.edgeMarkRecording,
                  ]}
               />
            </View>
         ))}

         <View style={styles.simulatorContent}>
            <Text style={styles.simulatorLabel}>Simulated camera</Text>

            <View style={styles.statusRow}>
               <Text style={styles.statusChip}>
                  {facing === "back" ? "Back camera" : "Front camera"}
               </Text>
               <Text style={[styles.statusChip, flashEnabled && styles.statusChipActive]}>
                  {flashEnabled ? "Flash on" : "Flash off"}
               </Text>
               {isRecording && (
                  <Text style={[styles.statusChip, styles.statusChipRecording]}>● REC</Text>
               )}
            </View>

            <View style={styles.eventLog}>
               {events.length === 0 ? (
                  <Text style={styles.eventEmpty}>Tap to take a photo, hold to record</Text>
               ) : (
                  events.map((event, index) => (
                     <Text
                        key={event.id}
                        style={[styles.eventText, { opacity: 1 - index * 0.15 }]}
                        numberOfLines={1}
                     >
                        <Text style={styles.eventTime}>{formatTime(event.at)}  </Text>
                        {event.label}
                     </Text>
                  ))
               )}
            </View>
         </View>

         <Animated.View
            pointerEvents="none"
            style={[styles.fill, { backgroundColor: "white", opacity: shutterOpacity }]}
         />
      </View>
   );
}

export default function CameraPlaceholder(props: CameraPlaceholderProps) {
   const { colors } = useAppTheme();

   if (props.variant === "simulator") {
      return <SimulatorPreview {...props} />;
   }

   return (
      <View style={[styles.fill, styles.centered, { backgroundColor: colors.background }]}>
         <Text style={[styles.permissionText, { color: colors.text }]}>
            Camera access is required
         </Text>
         <Pressable
            onPress={props.onRequestPermission}
            style={[styles.permissionButton, { backgroundColor: colors.primary }]}
         >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
         </Pressable>
      </View>
   );
}

const styles = StyleSheet.create({
   fill: {
      ...StyleSheet.absoluteFill,
   },
   centered: {
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 32,
   },
   simulatorContent: {
      alignItems: "center",
   },
   edgeMark: {
      backgroundColor: "white",
   },
   edgeMarkRecording: {
      backgroundColor: "#ff3b30",
   },
   horizontalMark: {
      width: EDGE_MARK_LENGTH,
      height: EDGE_MARK_THICKNESS,
   },
   verticalMark: {
      width: EDGE_MARK_THICKNESS,
      height: EDGE_MARK_LENGTH,
   },
   topLayer: {
      alignItems: "center",
      justifyContent: "flex-start",
   },
   bottomLayer: {
      alignItems: "center",
      justifyContent: "flex-end",
   },
   leftLayer: {
      alignItems: "flex-start",
      justifyContent: "center",
   },
   rightLayer: {
      alignItems: "flex-end",
      justifyContent: "center",
   },
   simulatorLabel: {
      color: "#888",
      fontSize: 15,
      textAlign: "center",
   },
   statusRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: 8,
      marginTop: 12,
   },
   statusChip: {
      color: "white",
      fontSize: 13,
      fontWeight: "600",
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
      overflow: "hidden",
      backgroundColor: "rgba(255, 255, 255, 0.12)",
   },
   statusChipActive: {
      color: "black",
      backgroundColor: "#FFD60A",
   },
   statusChipRecording: {
      backgroundColor: "#ff3b30",
   },
   eventLog: {
      marginTop: 20,
      gap: 6,
      alignItems: "center",
      minHeight: 120,
   },
   eventEmpty: {
      color: "#666",
      fontSize: 13,
   },
   eventText: {
      color: "white",
      fontSize: 13,
      fontVariant: ["tabular-nums"],
   },
   eventTime: {
      color: "#888",
   },
   permissionText: {
      fontSize: 16,
      marginBottom: 16,
      textAlign: "center",
   },
   permissionButton: {
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 12,
   },
   permissionButtonText: {
      color: "white",
      fontSize: 16,
      fontWeight: "600",
   },
});
