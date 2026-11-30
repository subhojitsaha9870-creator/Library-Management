/* ==========================================================================
   students.js  —  STUDENT MANAGEMENT PAGE
   --------------------------------------------------------------------------
   The Students, Faculty and Admins pages are identical apart from which
   table they work on. So instead of writing the same 250 lines three times,
   they all load js/members.js and simply tell it what to do:

        MembersPage.start('student');   -> uses the STUDENT table
        MembersPage.start('faculty');   -> uses the FACULTY table
        MembersPage.start('admin');     -> uses the ADMIN table

   That single line is the whole file.
   ========================================================================== */

MembersPage.start('student');
