import React from 'react';
import { Pressable, View } from 'react-native';
import { cn } from '../../lib/utils';

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  testID?: string;
}

export function Switch({ checked, onCheckedChange, testID }: SwitchProps) {
  return (
    <Pressable
      testID={testID}
      onPress={() => onCheckedChange(!checked)}
      className={cn(
        'w-12 h-7 rounded-full justify-center px-0.5',
        checked ? 'bg-blue-600' : 'bg-slate-600',
      )}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
    >
      <View
        className={cn('w-6 h-6 rounded-full bg-white shadow', checked ? 'self-end' : 'self-start')}
      />
    </Pressable>
  );
}
