import { useMemo } from 'react';
import { Alert, Button, Modal, Typography } from 'antd';
import { useListStore } from '../store/listStore';
import { useSettingStore } from '../store/settingStore';
import { mergeBibtex } from '../services/bibtexGenerator';

const { Paragraph } = Typography;

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function ExportPreview({ open, onClose }: Props) {
  const items = useListStore((s) => s.items);
  const settings = useSettingStore((s) => s.settings);

  const { bibtex, warnings } = useMemo(
    () => mergeBibtex(items, settings.citationKeyRule, settings.exportFields),
    [items, settings],
  );

  const download = () => {
    const blob = new Blob([bibtex], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'references.bib';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal
      title="BibTeX 导出预览"
      open={open}
      onCancel={onClose}
      width={720}
      footer={[
        <Button key="cancel" onClick={onClose}>
          关闭
        </Button>,
        <Button key="download" type="primary" onClick={download}>
          下载 .bib 文件
        </Button>,
      ]}
    >
      {warnings.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message={warnings.join('；')}
        />
      )}
      <Paragraph
        style={{
          maxHeight: 400,
          overflow: 'auto',
          background: '#f6f6f6',
          padding: 12,
          borderRadius: 6,
          whiteSpace: 'pre-wrap',
          fontFamily: 'monospace',
          fontSize: 12,
          marginBottom: 0,
        }}
      >
        {bibtex}
      </Paragraph>
    </Modal>
  );
}
