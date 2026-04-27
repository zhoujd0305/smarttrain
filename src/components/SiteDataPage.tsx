import React, { useState } from 'react';
import {
  Box,
} from '@mui/material';
import {
  Dashboard,
  Assessment,
  School,
} from '@mui/icons-material';
import SiteDataDashboard from './SiteDataDashboard';
import SiteAnalysisReportManager from './SiteAnalysisReportManager';
import UserLearningDurationManager from './UserLearningDurationManager';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index }) => {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`site-data-tabpanel-${index}`}
      aria-labelledby={`site-data-tab-${index}`}
    >
      {value === index && <Box sx={{ pt: 3 }}>{children}</Box>}
    </div>
  );
};

const tabItems = [
  { value: 0, label: '数据概览', icon: Dashboard },
  { value: 1, label: 'AI分析报告', icon: Assessment },
  { value: 2, label: '学习时长管理', icon: School },
];

const SiteDataPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState(0);

  const handleTabChange = (newValue: number) => {
    setActiveTab(newValue);
  };

  return (
    <Box sx={{ width: '100%' }}>
      {/* 白色卡片容器 */}
      <Box sx={{
        backgroundColor: '#fff',
        borderRadius: '8px',
        boxShadow: '0 1px 2px rgba(0, 0, 0, 0.06)',
      }}>
        {/* 左对齐的下划线样式导航 */}
        <Box sx={{
          display: 'flex',
          alignItems: 'center',
          borderBottom: '1px solid #f0f0f0',
          px: 3,
        }}>
          {tabItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.value;
            return (
              <Box
                key={item.value}
                onClick={() => handleTabChange(item.value)}
                sx={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  py: '14px',
                  px: '16px',
                  fontSize: '14px',
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#c41e3a' : '#8b6b6b',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                  userSelect: 'none',
                  '&:hover': {
                    color: isActive ? '#c41e3a' : '#5c4033',
                  },
                  '&::after': {
                    content: '""',
                    position: 'absolute',
                    bottom: 0,
                    left: '16px',
                    right: '16px',
                    height: '2px',
                    backgroundColor: isActive ? '#c41e3a' : 'transparent',
                    transition: 'all 0.3s ease',
                  },
                }}
              >
                <Icon sx={{ fontSize: 16, color: isActive ? '#c41e3a' : '#8b6b6b' }} />
                {item.label}
              </Box>
            );
          })}
        </Box>

        {/* 内容区域 */}
        <Box sx={{ px: 3, pb: 3 }}>
          <TabPanel value={activeTab} index={0}>
            <SiteDataDashboard />
          </TabPanel>

          <TabPanel value={activeTab} index={1}>
            <SiteAnalysisReportManager />
          </TabPanel>

          <TabPanel value={activeTab} index={2}>
            <UserLearningDurationManager />
          </TabPanel>
        </Box>
      </Box>
    </Box>
  );
};

export default SiteDataPage;
