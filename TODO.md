# To-do

## Complete residential coverage

Unnamed homes can be added with coordinates, affiliation, notes, tags, visits, and follow-ups. Map pins default to affiliation colors and can be filtered by affiliation or switched to follow-up colors. Unknown affiliation remains separate from confirmed non-members.

- [x] Retrieve public UGRC address points and trace the supplied ward screenshot as an explicitly approximate reference.
- [x] Reconcile public residential points against existing addresses/units, show missing home pins, and save their notes, visits, and follow-ups on first edit.
- [ ] Verify residential coverage against the source inventory before describing the map as showing every home.

The local implementation uses 200 public residential address points inside the screenshot reference. Against the current 183 stored records it adds 75 pins, including three near the reference edge. The source also has non-residential/uncertain points held for separate review; the screenshot trace is not an official boundary polygon. Production has not been changed by this feature.

## Next: Password sign-in and password management

- [ ] Support email-and-password sign-in alongside Google sign-in, so users do not need a Google account or a recurring email link.
- [ ] Let admins enable password access for an authorized email and issue a temporary password that can be shared in person, by phone, or by email.
- [ ] Require the user to choose their own password on first login.
- [ ] Let users change their password and let admins reset forgotten passwords.
- [ ] Offer “Keep me signed in” for personal devices, with sign-out and session revocation when access is removed or credentials are reset.
- [ ] Apply the existing admin and regular-user permissions to both sign-in methods.
- [ ] Store securely hashed passwords, expire temporary passwords, limit sign-in attempts, and record administrative password resets without recording passwords.
- [ ] Verify first-login password changes, resets, both roles, and revoked access before release.

This is planned work. Production currently supports Google sign-in only.
