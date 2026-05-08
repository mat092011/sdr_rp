import os
import re

directory = "frontend/src"

# Define the replacement mapping based on our defined theme configuration.
# We'll replace both standard classNames like text-[#f0f4ff] and inline styles like '#f0f4ff'
# Since we updated tailwind.config.ts with the `theme` object:
# e.g., text-theme-text, bg-theme-bg, bg-theme-panel, text-theme-secondary
class_replacements = {
    # text colors
    r'text-\[#f0f4ff\]': 'text-theme-text',
    r'text-\[#85a8ff\]': 'text-theme-secondary',
    r'text-\[#b9cdff\]': 'text-theme-secondary', # mapping to secondary
    r'text-\[#d0dcff\]': 'text-theme-secondary',

    # bg colors
    r'bg-\[#030b1a\]': 'bg-theme-bg',
    r'bg-\[#0033e6\]': 'bg-theme-primary',
    r'bg-\[#0055ff\]': 'bg-theme-primary-hover',

    # panel bgs with rgba
    r'bg-\[rgba\(8,16,48,0\.6\)\]': 'bg-theme-panel',
    r'bg-\[rgba\(3,11,26,0\.85\)\]': 'bg-theme-bg-alpha',

    # borders
    r'border-\[rgba\(77,120,255,0\.15\)\]': 'border-theme-panel-border',
    r'border-\[rgba\(77,120,255,0\.1\)\]': 'border-theme-panel-border',
    r'border-\[rgba\(77,120,255,0\.2\)\]': 'border-theme-panel-border',

    # transparent accents
    r'bg-\[rgba\(77,120,255,0\.1\)\]': 'bg-theme-alpha-10',
    r'bg-\[rgba\(77,120,255,0\.15\)\]': 'bg-theme-alpha-15',
    r'bg-\[rgba\(77,120,255,0\.2\)\]': 'bg-theme-alpha-20',
    r'bg-\[rgba\(77,120,255,0\.25\)\]': 'bg-theme-alpha-25',

    # specific rgba for hover
    r'hover:bg-\[rgba\(77,120,255,0\.1\)\]': 'hover:bg-theme-panel-hover',
    r'hover:bg-\[rgba\(77,120,255,0\.15\)\]': 'hover:bg-theme-alpha-15',
    r'hover:bg-\[rgba\(77,120,255,0\.2\)\]': 'hover:bg-theme-alpha-20',

    # statuses
    r'text-\[#00c875\]': 'text-theme-success',
    r'bg-\[rgba\(0,180,100,0\.15\)\]': 'bg-theme-success-bg',
    r'bg-\[rgba\(0,200,117,0\.12\)\]': 'bg-theme-success-bg',
    r'text-\[#fbbf24\]': 'text-theme-warning',
    r'bg-\[rgba\(251,191,36,0\.15\)\]': 'bg-theme-warning-bg',
    r'text-\[#ff7878\]': 'text-theme-danger',
    r'bg-\[rgba\(255,60,60,0\.08\)\]': 'bg-theme-danger-bg',
    r'hover:text-red-400': 'hover:text-theme-danger',
    r'hover:bg-\[rgba\(255,60,60,0\.08\)\]': 'hover:bg-theme-danger-bg',

    # specific colors that can remain or map to primary
    r'text-\[#4d78ff\]': 'text-brand-400 dark:text-brand-400',
    r'text-\[#00b4ff\]': 'text-brand-300 dark:text-brand-300',
    r'bg-\[rgba\(0,180,255,0\.15\)\]': 'bg-brand-50 dark:bg-brand-900/50',
}

# For inline styles (e.g. style={{ color: '#f0f4ff' }})
inline_replacements = {
    r"'#030b1a'": "'var(--bg-base)'",
    r"'#f0f4ff'": "'var(--text-primary)'",
    r"'#85a8ff'": "'var(--text-secondary)'",
    r"'rgba\(3,\s*11,\s*26,\s*0\.85\)'": "'var(--bg-base-alpha)'",
    r"'rgba\(8,\s*16,\s*48,\s*0\.6\)'": "'var(--bg-panel)'",
    r"'rgba\(77,\s*120,\s*255,\s*0\.15\)'": "'var(--bg-panel-border)'",
    r"'rgba\(8,\s*18,\s*40,\s*0\.97\)'": "'var(--bg-dropdown)'",
}

def process_file(filepath):
    with open(filepath, 'r') as f:
        content = f.read()

    original_content = content

    for pattern, replacement in class_replacements.items():
        content = re.sub(pattern, replacement, content)

    for pattern, replacement in inline_replacements.items():
        content = re.sub(pattern, replacement, content)

    # More aggressive replace for variables that could be in double quotes or template literals
    # We will safely ignore ones in actual code if possible, but they are mostly colors
    content = content.replace('"#030b1a"', 'var(--bg-base)')
    content = content.replace('rgba(3,11,26,0.92)', 'var(--bg-base-alpha)')
    content = content.replace('rgba(8,18,40,0.97)', 'var(--bg-dropdown)')

    if content != original_content:
        with open(filepath, 'w') as f:
            f.write(content)
        return True
    return False

modified_files = 0
for root, _, files in os.walk(directory):
    for file in files:
        if file.endswith('.tsx') or file.endswith('.ts'):
            if process_file(os.path.join(root, file)):
                modified_files += 1

print(f"Modified {modified_files} files.")

# Add #3a5299
extra_class_replacements = {
    r'text-\[#3a5299\]': 'text-theme-secondary opacity-70'
}

for root, _, files in os.walk(directory):
    for file in files:
        if file.endswith('.tsx') or file.endswith('.ts'):
            filepath = os.path.join(root, file)
            with open(filepath, 'r') as f:
                content = f.read()
            original_content = content
            for pattern, replacement in extra_class_replacements.items():
                content = re.sub(pattern, replacement, content)
            if content != original_content:
                with open(filepath, 'w') as f:
                    f.write(content)
