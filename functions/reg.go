package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func HandleReg(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	err := r.ParseMultipartForm(10 << 20) // 10 MB max file size
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error parsing form data",
		})
		return
	}

	var userData struct {
		Nickname          string `json:"nickname"`
		DateOfBirth       string `json:"date_of_birth"`
		Gender            string `json:"gender"`
		Firstname         string `json:"firstname"`
		Lastname          string `json:"lastname"`
		Email             string `json:"email"`
		Password          string `json:"password"`
		AboutMe           string `json:"about_me"`
		ProfileVisibility string `json:"profile_visibility"`
	}

	// Get form values
	userData.DateOfBirth = r.FormValue("date_of_birth")
	userData.Gender = r.FormValue("gender")
	userData.Firstname = r.FormValue("firstname")
	userData.Lastname = r.FormValue("lastname")
	userData.Email = r.FormValue("email")
	userData.Password = r.FormValue("password")
	userData.Nickname = r.FormValue("nickname")
	userData.AboutMe = r.FormValue("about_me")
	userData.ProfileVisibility = r.FormValue("profile_visibility")

	// Trim required fields
	userData.DateOfBirth = strings.TrimSpace(userData.DateOfBirth)
	userData.Gender = strings.TrimSpace(userData.Gender)
	userData.Firstname = strings.TrimSpace(userData.Firstname)
	userData.Lastname = strings.TrimSpace(userData.Lastname)
	userData.Email = strings.TrimSpace(userData.Email)

	// Validate required fields only
	if userData.DateOfBirth == "" || userData.Gender == "" || userData.Firstname == "" || userData.Lastname == "" ||
		userData.Email == "" || userData.Password == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Required fields cannot be empty",
		})
		return
	}

	// Handle avatar file upload
	var avatarPath string
	file, handler, err := r.FormFile("avatar")
	if err == nil {
		defer file.Close()

		if !isValidImageFormat(file) {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Invalid image format. Please upload JPG, JPEG, PNG, or GIF",
			})
			return
		}

		// Ensure uploads directory exists
		os.MkdirAll("uploads/avatars", 0755)

		// Create unique filename
		avatarPath = fmt.Sprintf("/uploads/avatars/%d_%s", time.Now().UnixNano(), handler.Filename)

		// Save the file (without leading slash for filesystem)
		f, err := os.OpenFile(avatarPath[1:], os.O_WRONLY|os.O_CREATE, 0666)
		if err == nil {
			defer f.Close()
			io.Copy(f, file)
		}
	}

	// Hash password
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(userData.Password), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("Error hashing password: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing registration",
		})
		return
	}

	// Create user instance
	user := &User{
		NickName:          userData.Nickname,
		DateOfBirth:       userData.DateOfBirth,
		Gender:            userData.Gender,
		FirstName:         userData.Firstname,
		LastName:          userData.Lastname,
		Email:             userData.Email,
		Password:          string(hashedPassword),
		Avatar:            avatarPath,
		AboutMe:           userData.AboutMe,
		ProfileVisibility: userData.ProfileVisibility,
	}

	// Insert user into the database
	if err := InsertUser(db, user); err != nil {
		log.Printf("Error inserting user: %v", err)
		if strings.Contains(err.Error(), "UNIQUE constraint failed: users.email") {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Email already taken",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Error processing registration",
			})
		}
		return
	}

	// Get the user ID of the newly registered user
	var userID int
	err = db.QueryRow("SELECT user_id FROM users WHERE email = ?", userData.Email).Scan(&userID)
	if err != nil {
		log.Printf("Error getting user ID: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating session",
		})
		return
	}

	log.Printf("Creating session for user ID: %d", userID)
	// Create session for the new user
	sessionID := CreateSession(w, userID, db)
	if sessionID == "" {
		log.Printf("Error creating session for user ID %d", userID)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating session",
		})
		return
	}
	log.Printf("Successfully created session with ID: %s", sessionID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Registration successful",
	})
}

func isValidImageFormat(file multipart.File) bool {
	// Read the first 512 bytes to determine the content type
	buffer := make([]byte, 512)
	_, err := file.Read(buffer)
	if err != nil {
		return false
	}

	// Reset the file pointer back to start
	file.Seek(0, 0)

	// Get the content type
	contentType := http.DetectContentType(buffer)

	// List of allowed image formats
	validTypes := map[string]bool{
		"image/jpeg": true,
		"image/jpg":  true,
		"image/png":  true,
		"image/gif":  true,
	}

	return validTypes[contentType]
}
