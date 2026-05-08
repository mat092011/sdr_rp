import re

public_nav_path = 'frontend/src/features/landing/PublicNav.tsx'
with open(public_nav_path, 'r') as f:
    public_nav_content = f.read()

# Add ThemeToggle to unauthenticated state as well if not already added
if '<ThemeToggle />' in public_nav_content:
    print("Already added in authenticated state. Now adding to unauth state.")

# Find the unauthenticated block:
# ) : (
#   <button
#     onClick={() => navigate('/login')}
unauth_replace = """) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <ThemeToggle />
            <button"""

if ") : (\n          <button" in public_nav_content:
    public_nav_content = public_nav_content.replace(
        ") : (\n          <button",
        unauth_replace
    )
    # Don't forget to close the div:
    #             Get Started
    #           </button>
    #         )}
    public_nav_content = public_nav_content.replace(
        "            Get Started\n          </button>\n        )}",
        "            Get Started\n          </button>\n          </div>\n        )}"
    )

with open(public_nav_path, 'w') as f:
    f.write(public_nav_content)
print("PublicNav modifications complete.")
