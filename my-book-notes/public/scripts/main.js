// public/scripts/main.js

document.addEventListener('DOMContentLoaded', () => {
    
    // --- 1. Potvrda brisanja (Bolji UX nego inline JS) ---
    // Pronađite sve forme za brisanje
    const deleteForms = document.querySelectorAll('form[action^="/delete/"]');

    deleteForms.forEach(form => {
        form.addEventListener('submit', function(event) {
            // Prikaz dijaloga za potvrdu
            const confirmed = confirm('Da li ste sigurni da želite trajno obrisati ovu belešku? Ova akcija je neopoziva.');
            
            if (!confirmed) {
                // Ako korisnik klikne "Cancel", spreči slanje forme
                event.preventDefault();
            }
        });
    });

    // --- 2. Dinamički prikaz godine (Footer) ---
    // (Ako dodate footer u parcijalima)
    const yearSpan = document.getElementById('current-year');
    if (yearSpan) {
        yearSpan.textContent = new Date().getFullYear();
    }
    
    // --- 3. Osnovna validacija forme (Opciono, ali korisno) ---
    const bookForm = document.querySelector('.book-form');
    if (bookForm) {
        bookForm.addEventListener('submit', function(event) {
            const ratingInput = document.getElementById('my_rating');
            
            // Provera da li je ocena u opsegu 1-5
            if (ratingInput && (ratingInput.value < 1 || ratingInput.value > 5)) {
                alert('Ocena mora biti između 1 i 5.');
                event.preventDefault();
                ratingInput.focus();
            }
        });
    }
});