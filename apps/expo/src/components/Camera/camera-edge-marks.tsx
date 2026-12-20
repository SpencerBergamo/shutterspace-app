import { StyleSheet, View } from "react-native";

const EDGE_MARK_LENGTH = 32;
const EDGE_MARK_THICKNESS = 3;

interface CameraEdgeMarksProps {
   /** Defaults to white; e.g. red while recording. */
   color?: string;
}

/**
 * Dev aid for the simulator, which renders no camera feed: a short mark flush
 * with the middle of each edge, showing exactly where the preview would draw.
 * Fills its parent; place it inside the view the camera would fill.
 */
export default function CameraEdgeMarks({ color = "white" }: CameraEdgeMarksProps) {
   return (
      <>
         {/*
           Each mark sits in its own full-bleed layer and is aligned with flexbox, so the
           parent's padding can't skew percentage offsets.
         */}
         {(["top", "bottom", "left", "right"] as const).map((edge) => (
            <View key={edge} pointerEvents="none" style={[styles.fill, styles[`${edge}Layer`]]}>
               <View
                  style={[
                     { backgroundColor: color },
                     edge === "top" || edge === "bottom" ? styles.horizontalMark : styles.verticalMark,
                  ]}
               />
            </View>
         ))}
      </>
   );
}

const styles = StyleSheet.create({
   fill: {
      ...StyleSheet.absoluteFill,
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
});
