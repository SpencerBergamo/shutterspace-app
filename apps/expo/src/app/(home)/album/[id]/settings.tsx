import { toolbarIcon } from "@/src/components/PlatformIcon/toolbar-icon";
import { router, Stack } from "expo-router";
import { View } from "react-native";


export default function AlbumSettingsModal() {


   return (
      <View style={{ flex: 1, padding: 16 }} >

         <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button icon={toolbarIcon("close")} accessibilityLabel="Close" onPress={() => router.back()} />
         </Stack.Toolbar>
         <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button icon={toolbarIcon("share")} accessibilityLabel="Share" onPress={() => router.back()} />
            <Stack.Toolbar.Button icon={toolbarIcon("compose")} accessibilityLabel="Edit Album" onPress={() => router.back()} />
         </Stack.Toolbar>


      </View>
   )
}