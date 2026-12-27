import React, { useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Bot } from 'lucide-react-native';

const AI_ROBOT_AVATAR_IMG = require('../../../assets/ai-robot-avatar.png');

export interface AiRobotAvatarProps {
  size?: number;
  borderRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Avatar Robot AI Tin Học đồng nhất trên Mobile App (với fallback vector khi lỗi tải ảnh).
 */
export function AiRobotAvatar({
  size = 44,
  borderRadius,
  borderWidth = 0,
  borderColor = '#FFFFFF',
  style,
}: AiRobotAvatarProps) {
  const [failed, setFailed] = useState(false);
  const resolvedRadius = borderRadius ?? Math.round(size / 2);

  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: resolvedRadius,
          borderWidth,
          borderColor,
        },
        style,
      ]}
    >
      {!failed ? (
        <Image
          source={AI_ROBOT_AVATAR_IMG}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Bot size={Math.max(14, Math.round(size * 0.52))} color="#FFFFFF" strokeWidth={2.2} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
