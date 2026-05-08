import re

app_path = 'frontend/src/App.tsx'
with open(app_path, 'r') as f:
    app_content = f.read()

# Add ThemeProvider and ThemeToggle imports
app_content = app_content.replace(
    "import { TenantProvider, useTenant } from './contexts/TenantContext';",
    "import { TenantProvider, useTenant } from './contexts/TenantContext';\nimport { ThemeProvider } from './contexts/ThemeContext';\nimport { ThemeToggle } from './components/ThemeToggle';"
)

# Add ThemeToggle to NavBar right side
app_content = app_content.replace(
    '<NavLink to="/profile" className={profileCls}>Profile</NavLink>',
    '<NavLink to="/profile" className={profileCls}>Profile</NavLink>\n            <ThemeToggle />'
)

# Wrap AppShell in ThemeProvider
app_content = app_content.replace(
    '<TenantProvider>',
    '<ThemeProvider>\n          <TenantProvider>'
).replace(
    '</TenantProvider>',
    '</TenantProvider>\n          </ThemeProvider>'
)

with open(app_path, 'w') as f:
    f.write(app_content)

public_nav_path = 'frontend/src/features/landing/PublicNav.tsx'
with open(public_nav_path, 'r') as f:
    public_nav_content = f.read()

# Add ThemeToggle import to PublicNav
public_nav_content = public_nav_content.replace(
    "import { useAuth } from '../../contexts/AuthContext';",
    "import { useAuth } from '../../contexts/AuthContext';\nimport { ThemeToggle } from '../../components/ThemeToggle';"
)

# Add ThemeToggle to PublicNav right side
public_nav_content = public_nav_content.replace(
    '<div style={{ display: \'flex\', alignItems: \'center\', gap: \'1rem\' }}>',
    '<div style={{ display: \'flex\', alignItems: \'center\', gap: \'1rem\' }}>\n            <ThemeToggle />'
)

with open(public_nav_path, 'w') as f:
    f.write(public_nav_content)

print("Modifications done.")
