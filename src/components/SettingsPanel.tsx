import { Checkbox, Divider, Radio, Typography } from 'antd';
import { useSettingStore } from '../store/settingStore';
import { FIELD_LABELS } from '../services/bibtexGenerator';
import type { CitationKeyRule } from '../types';

const { Text } = Typography;

const KEY_RULES: { label: string; value: CitationKeyRule }[] = [
  { label: 'DBLP Key（默认）', value: 'dblpKey' },
  { label: '第一作者 + 年份', value: 'authorYear' },
  { label: '第一作者 + 标题 + 年份', value: 'authorTitleYear' },
];

export default function SettingsPanel() {
  const settings = useSettingStore((s) => s.settings);
  const update = useSettingStore((s) => s.update);
  const setExportField = useSettingStore((s) => s.setExportField);

  return (
    <div>
      <Divider orientation="left">引用键规则</Divider>
      <Radio.Group
        value={settings.citationKeyRule}
        onChange={(e) => update({ citationKeyRule: e.target.value })}
        options={KEY_RULES}
        optionType="button"
        style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
      />

      <Divider orientation="left">导出字段</Divider>
      <Text type="secondary" style={{ display: 'block', marginBottom: 12 }}>
        取消勾选后，对应字段将不出现在生成的 BibTeX 中（author/title/year
        等必需字段不可取消）。
      </Text>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Object.entries(FIELD_LABELS).map(([field, label]) => (
          <Checkbox
            key={field}
            checked={settings.exportFields[field] !== false}
            onChange={(e) => setExportField(field, e.target.checked)}
          >
            {label}
          </Checkbox>
        ))}
      </div>
    </div>
  );
}
