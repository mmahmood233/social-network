package forum

import (
	"database/sql"
	"encoding/json"
	"golang.org/x/crypto/bcrypt"
	"log"
	"net/http"
	"strings"
	// "time"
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

	var userData struct {
		Nickname    string `json:"nickname"`
		DateOfBirth string `json:"date_of_birth"`
		Gender      string `json:"gender"`
		Firstname   string `json:"firstname"`
		Lastname    string `json:"lastname"`
		Email       string `json:"email"`
		Password    string `json:"password"`
		Avatar      string `json:"avatar"`
		AboutMe     string `json:"about_me"`
	}

	// Decode JSON request
	if err := json.NewDecoder(r.Body).Decode(&userData); err != nil {
		log.Printf("Error decoding JSON: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Trim input fields
	userData.Nickname = strings.TrimSpace(userData.Nickname)
	userData.DateOfBirth = strings.TrimSpace(userData.DateOfBirth)
	userData.Gender = strings.TrimSpace(userData.Gender)
	userData.Firstname = strings.TrimSpace(userData.Firstname)
	userData.Lastname = strings.TrimSpace(userData.Lastname)
	userData.Email = strings.TrimSpace(userData.Email)

	// Validate required fields
	if userData.Nickname == "" || userData.DateOfBirth == "" || userData.Gender == "" ||
		userData.Firstname == "" || userData.Lastname == "" || userData.Email == "" || userData.Password == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "All fields are required",
		})
		return
	}

	// Parse date of birth
	// dob, err := time.Parse("2006-01-02", userData.DateOfBirth)
	// if err != nil || dob.After(time.Now().AddDate(-18, 0, 0)) {
	// 	json.NewEncoder(w).Encode(map[string]interface{}{
	// 		"success": false,
	// 		"error":   "Invalid date of birth (must be at least 18 years old)",
	// 	})
	// 	return
	// }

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
		NickName:    userData.Nickname,
		DateOfBirth: userData.DateOfBirth,
		Gender:      userData.Gender,
		FirstName:   userData.Firstname,
		LastName:    userData.Lastname,
		Email:       userData.Email,
		Password:    string(hashedPassword),
		Avatar:      userData.Avatar,
		AboutMe:     userData.AboutMe,
	}

	// Insert user into the database
	if err := InsertUser(db, user); err != nil {
		log.Printf("Error inserting user: %v", err)
		if strings.Contains(err.Error(), "UNIQUE constraint failed: users.email") {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Email already taken",
			})
		} else if strings.Contains(err.Error(), "UNIQUE constraint failed: users.nickname") {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Username already taken",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Error processing registration",
			})
		}
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Registration successful",
	})
}