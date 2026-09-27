import React from 'react'
import { Users, ShieldAlert, ShieldCheck, Microscope } from 'lucide-react'

export default function AdminStats({ users = [], applications = [], totalEvaluations = 0 }) {
  const totalUsers = users.length
  const pendingUsers = applications.filter(item => (item.status || 'pending') === 'pending').length
  const verifiedUsers = applications.filter(item => item.status === 'approved').length

  const stats = [
    {
      label: 'Total Researchers',
      value: totalUsers,
      icon: <Users size={22} color="var(--accent-cyan-dark)" />,
      bg: 'linear-gradient(135deg, var(--surface-cyan) 0%, #FFFFFF 100%)',
      border: '1px solid rgba(34, 211, 238, 0.15)',
      glow: 'rgba(34, 211, 238, 0.05)'
    },
    {
      label: 'Pending Approvals',
      value: pendingUsers,
      icon: <ShieldAlert size={22} color="var(--accent-gold-dark)" />,
      bg: 'linear-gradient(135deg, var(--surface-cream) 0%, #FFFFFF 100%)',
      border: '1px solid rgba(197, 160, 40, 0.18)',
      glow: 'rgba(197, 160, 40, 0.06)'
    },
    {
      label: 'Verified Clinicians',
      value: verifiedUsers,
      icon: <ShieldCheck size={22} color="#10B981" />,
      bg: 'linear-gradient(135deg, #F0FDF4 0%, #FFFFFF 100%)',
      border: '1px solid rgba(16, 185, 129, 0.15)',
      glow: 'rgba(16, 185, 129, 0.05)'
    },
    {
      label: 'Total Evaluations',
      value: totalEvaluations,
      icon: <Microscope size={22} color="#8B5CF6" />,
      bg: 'linear-gradient(135deg, #F5F3FF 0%, #FFFFFF 100%)',
      border: '1px solid rgba(139, 92, 246, 0.15)',
      glow: 'rgba(139, 92, 246, 0.05)'
    }
  ]

  return (
    <div style={styles.grid}>
      {stats.map((stat, i) => (
        <div 
          key={i} 
          className="glass-panel" 
          style={{ 
            ...styles.card, 
            background: stat.bg, 
            borderColor: stat.border.split(':')[1]?.trim(),
            boxShadow: `0 10px 30px rgba(0,0,0,0.03), 0 1px 3px rgba(0,0,0,0.01), inset 0 0 12px ${stat.glow}`
          }}
        >
          <div style={styles.header}>
            <span style={styles.label}>{stat.label}</span>
            <div style={styles.iconFrame}>{stat.icon}</div>
          </div>
          <span style={styles.value}>{stat.value}</span>
        </div>
      ))}
    </div>
  )
}

const styles = {
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '20px',
    width: '100%',
    marginBottom: '32px',
    animation: 'fadeIn 0.5s ease-out'
  },
  card: {
    padding: '24px',
    borderRadius: '24px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '12px',
    transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.3s ease',
    cursor: 'default',
    minHeight: '135px'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%'
  },
  label: {
    fontSize: '13px',
    fontWeight: 600,
    color: 'var(--text-soft)',
    textTransform: 'uppercase',
    letterSpacing: '0.05em'
  },
  iconFrame: {
    width: '40px',
    height: '40px',
    borderRadius: '12px',
    background: '#FFFFFF',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 4px 10px rgba(0,0,0,0.04)',
    border: '1px solid rgba(0,0,0,0.02)'
  },
  value: {
    fontSize: '36px',
    fontWeight: 800,
    lineHeight: 1,
    letterSpacing: '-0.04em',
    color: 'var(--text-dark)',
    fontFamily: 'Outfit'
  }
}
