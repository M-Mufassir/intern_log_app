import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { colors, dayTypeColor, font } from '../theme';
import type { DailyLog } from '../types';
import { addDays, isWeekend, parseISO } from '../utils/dates';
import { wordCount } from '../utils/text';

const LEGEND: [string, string][] = [
  ['Work', dayTypeColor.work],
  ['Holiday', dayTypeColor.holiday],
  ['Leave', dayTypeColor.leave],
  ['Sick', dayTypeColor.sick],
  ['Exam', dayTypeColor.exam],
  ['Missed', colors.mutedBar],
];

/** Horizontally scrollable bar chart: one bar per working day, height = words written, colour = day type. */
export default function LogFlowChart({
  start,
  end,
  today,
  logs,
  onSelectDate,
}: {
  start: string;
  end: string;
  today: string;
  logs: DailyLog[];
  onSelectDate?: (date: string) => void;
}) {
  const [containerWidth, setContainerWidth] = useState(0);

  const { data, maxValue } = useMemo(() => {
    const byDate = new Map(logs.map((l) => [l.date, l]));
    const items: any[] = [];
    const last = today < end ? today : end;
    let peak = 0;
    for (let d = start; d <= last; d = addDays(d, 1)) {
      if (isWeekend(d) && !byDate.has(d)) continue;
      const log = byDate.get(d);
      const dt = parseISO(d);
      const words = log ? Math.max(wordCount(log.finalText), 12) : 0;
      if (words > peak) peak = words;
      items.push({
        value: words,
        frontColor: log ? (dayTypeColor[log.dayType] ?? colors.primarySoft) : colors.mutedBar,
        label: `${dt.getDate()}/${dt.getMonth() + 1}`,
        onPress: onSelectDate ? () => onSelectDate(d) : undefined,
      });
    }
    // Guarantee non-zero maxValue so all-unlogged days never render broken 0/0 Y-axis ticks
    const safeMax = Math.max(60, Math.ceil((peak * 1.15) / 30) * 30);
    return { data: items, maxValue: safeMax };
  }, [start, end, today, logs, onSelectDate]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0 && w !== containerWidth) setContainerWidth(w);
  };

  if (data.length === 0) {
    return <Text style={font.small}>Your graph will appear after your first working day.</Text>;
  }

  // Reserve room for yAxis labels so the chart fits cleanly inside its Card without horizontal clipping
  const yAxisWidth = 34;
  const chartWidth = containerWidth > yAxisWidth + 40 ? containerWidth - yAxisWidth : undefined;

  return (
    <View onLayout={onLayout} style={{ overflow: 'hidden' }}>
      {containerWidth > 0 && (
        <BarChart
          data={data}
          width={chartWidth}
          parentWidth={containerWidth}
          yAxisLabelWidth={yAxisWidth}
          maxValue={maxValue}
          height={150}
          barWidth={18}
          spacing={18}
          initialSpacing={10}
          endSpacing={14}
          roundedTop
          hideRules
          noOfSections={3}
          yAxisThickness={0}
          xAxisColor={colors.border}
          yAxisTextStyle={{ color: colors.textDim, fontSize: 10 }}
          xAxisLabelTextStyle={{ color: colors.textDim, fontSize: 9, width: 32, textAlign: 'center' }}
          labelWidth={32}
          isAnimated
          scrollToEnd
          backgroundColor="transparent"
        />
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
        {LEGEND.map(([label, color]) => (
          <View key={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: color }} />
            <Text style={{ color: colors.textDim, fontSize: 10 }}>{label}</Text>
          </View>
        ))}
      </View>
      <Text style={[font.small, { marginTop: 6 }]}>
        Swipe sideways · tap any bar to open that day · height = words written.
      </Text>
    </View>
  );
}
