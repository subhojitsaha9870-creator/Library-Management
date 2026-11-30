/* ==========================================================================
   admins.js  —  ADMINISTRATOR MANAGEMENT PAGE
   --------------------------------------------------------------------------
   Loads the shared member-page engine and points it at the ADMIN table.

   It also adds one small safety check on top of the shared engine: this page
   warns us when only one administrator is left, because deleting the last one
   would lock everybody out of the system.
   ========================================================================== */

MembersPage.start('admin');

/* Show the "only one admin left" banner once the shared engine has rendered. */
document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () {
        const box = document.getElementById('lastAdmin');
        if (box && DB.all('admin').length <= 1) box.classList.remove('d-none');
    }, 400);
});
