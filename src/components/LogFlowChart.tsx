import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { colors, dayTypeColor, font } from '../theme';
import type { DailyLog } from '../types';
import { addDays, isWeekend, parseISO } from '../utils/dates';
import { wordCount } from '../utils/text';

/** Horizontally scrollable "slide graph": one bar per working day, height = words written, colour = day type. */
export default function LogFlowChart({
  start,
  end,
  today,
  logs,
}: {
  start: string;
  end: string;
  today: string;
  logs: DailyLog[];
}) {
  const data = useMemo(() => {
    const byDate = new Map(logs.map((l) => [l.date, l]));
    const items: any[] = [];
    const last = today < end ? today : end;
    for (let d = start; d <= last; d = addDays(d, 1)) {
      if (isWeekend(d) && !byDate.has(d)) continue;
      const log = byDate.get(d);
      const dt = parseISO(d);
      const words = log ? Math.max(wordCount(log.finalText), 12) : 0;
      items.push({
        value: words,
        frontColor: log ? dayTypeColor[log.dayType] ?? colors.primarySoft : colors.border,
        label: `${dt.getDate()}/${dt.getMonth() + 1}`,
      });
    }
    return items;
  }, [start, end, today, logs]);

  if (data.length === 0) {
    return <Text style={font.small}>Your graph will appear after your first working day.</Text>;
  }

  return (
    <View>
      <BarChart
        data={data}
        height={150}
        barWidth={18}
        spacing={16}
        initialSpacing={10}
        roundedTop
        hideRules
        noOfSections={3}
        yAxisThickness={0}
        xAxisColor={colors.border}
        yAxisTextStyle={{ color: colors.textDim, fontSize: 10 }}
        xAxisLabelTextStyle={{ color: colors.textDim, fontSize: 9 }}
        isAnimated
        scrollToEnd
        backgroundColor="transparent"
      />
      <Text style={[font.small, { marginTop: 6 }]}>Swipe sideways - bar height = words written that day.</Text>
    </View>
  );
}
