import { useEffect, useState } from 'react';
import { Button, Drawer, Input, Space, Tag, Typography, message } from 'antd';
import { SettingOutlined } from '@ant-design/icons';
import ResultList from './components/ResultList';
import ExportList from './components/ExportList';
import SettingsPanel from './components/SettingsPanel';
import ExportPreview from './components/ExportPreview';
import DataStatusBanner from './components/DataStatusBanner';
import { useSearchStore } from './store/searchStore';
import { useListStore } from './store/listStore';

const { Title } = Typography;

export default function App() {
  const [input, setInput] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const search = useSearchStore((s) => s.search);
  const lastMessage = useListStore((s) => s.lastMessage);
  const clearMessage = useListStore((s) => s.clearMessage);
  const itemCount = useListStore((s) => s.items.length);

  useEffect(() => {
    if (lastMessage) {
      message.info(lastMessage);
      clearMessage();
    }
  }, [lastMessage, clearMessage]);

  const handleSearch = () => {
    const q = input.trim();
    if (!q) return;
    search(q);
  };

  return (
    <div className="app-shell" style={{ padding: 16 }}>
      <DataStatusBanner />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <Title level={4} style={{ margin: 0 }}>
          DBLP 文献管理 & BibTeX 生成
        </Title>
        <Space>
          <Button icon={<SettingOutlined />} onClick={() => setSettingsOpen(true)}>
            设置
          </Button>
          <Button
            type="primary"
            disabled={itemCount === 0}
            onClick={() => setPreviewOpen(true)}
          >
            生成 BibTeX
          </Button>
        </Space>
      </div>

      <div style={{ marginBottom: 12 }}>
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="输入关键词检索，支持 title:xxx / author:xxx，如：attention is all you need"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPressEnter={handleSearch}
            allowClear
          />
          <Button type="primary" onClick={handleSearch}>
            搜索
          </Button>
        </Space.Compact>
        <div style={{ marginTop: 4 }}>
          <Tag color="blue">提示：支持 title:、author:、year: 前缀检索</Tag>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 12,
          minHeight: 0,
        }}
      >
        <ResultList />
        <ExportList />
      </div>

      <Drawer
        title="设置"
        placement="right"
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        width={420}
      >
        <SettingsPanel />
      </Drawer>

      <ExportPreview open={previewOpen} onClose={() => setPreviewOpen(false)} />
    </div>
  );
}
