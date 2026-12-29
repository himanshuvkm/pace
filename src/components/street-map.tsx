import html from './map-document';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text } from 'react-native';
import { WebView } from 'react-native-webview';

const source = { html, baseUrl: 'https://pace.invalid/' };
const copyright = 'https://www.openstreetmap.org/copyright';

interface MapProps {
  mode: 'nearby' | 'route' | 'meeting';
  center: [number, number];
  radius?: number;
  points?: number[][];
  onMove: (lat: number, lng: number) => void;
  onSelect?: (index: number) => void;
}

export function StreetMap({ onMove, onSelect, ...data }: MapProps) {
  const ref = useRef<WebView<unknown>>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const payload = JSON.stringify(data);
  useEffect(() => {
    if (ready) ref.current?.injectJavaScript('window.renderMap(' + payload + ');true;');
  }, [ready, payload]);

  if (failed)
    return (
      <Pressable
        style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
        onPress={() => setFailed(false)}
      >
        <Text>Map unavailable. Tap to retry.</Text>
      </Pressable>
    );
  function fail() {
    setReady(false);
    setFailed(true);
  }
  return (
    <WebView<unknown>
      ref={ref}
      source={source}
      containerStyle={StyleSheet.absoluteFill}
      applicationNameForUserAgent="Pace/1.0 (com.anonymous.pace)"
      allowFileAccess={false}
      geolocationEnabled={false}
      onShouldStartLoadWithRequest={({ url }) => {
        if (url === copyright) void Linking.openURL(url).catch(() => {});
        return url === source.baseUrl || url === 'about:blank';
      }}
      onLoad={() => setReady(true)}
      onError={fail}
      onRenderProcessGone={fail}
      onMessage={({ nativeEvent }) => {
        const { point, index } = JSON.parse(nativeEvent.data);
        if (
          Array.isArray(point) &&
          point.every(Number.isFinite) &&
          Math.abs(point[0]) <= 90 &&
          Math.abs(point[1]) <= 180
        )
          onMove(point[0], point[1]);
        if (Number.isInteger(index)) onSelect?.(index);
      }}
    />
  );
}
