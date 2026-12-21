// The round-arrows button: loads the page again with the opening animation, as a click on the logo does.
document.getElementById("restart").addEventListener("click", () => {
  delete sessionStorage.recomfySplash;
  location.reload();
});
