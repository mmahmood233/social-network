package forum

import (
	"database/sql"
	"net/http"
	"strings"
	// "log"
	"strconv"
	"golang.org/x/crypto/bcrypt"
	"encoding/json"
)

func HandleReg(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Method not allowed",
		})
		return
	}

	var userData struct {
		Nickname  string `json:"nickname"`
		Age      string `json:"age"`
		Gender   string `json:"gender"`
		Firstname string `json:"firstname"`
		Lastname  string `json:"lastname"`
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if err := json.NewDecoder(r.Body).Decode(&userData); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid request format",
		})
		return
	}

	// Trim all input fields
	userData.Nickname = strings.TrimSpace(userData.Nickname)
	userData.Age = strings.TrimSpace(userData.Age)
	userData.Gender = strings.TrimSpace(userData.Gender)
	userData.Firstname = strings.TrimSpace(userData.Firstname)
	userData.Lastname = strings.TrimSpace(userData.Lastname)
	userData.Email = strings.TrimSpace(userData.Email)

	// Validate required fields
	if userData.Nickname == "" || userData.Age == "" || userData.Gender == "" || 
	   userData.Firstname == "" || userData.Lastname == "" || userData.Email == "" || userData.Password == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "All fields are required",
		})
		return
	}

	// Password validation
	if strings.Contains(userData.Password, " ") {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Password cannot contain spaces",
		})
		return
	}

	if len(userData.Password) < 8 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Password must be at least 8 characters long",
		})
		return
	}

	// Email validation
	if !strings.Contains(userData.Email, "@") || !strings.Contains(userData.Email, ".") {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid email format",
		})
		return
	}

	// Age validation
	ageInt, err := strconv.Atoi(userData.Age)
	if err != nil || ageInt < 18 || ageInt > 70 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Age must be between 18 and 70",
		})
		return
	}

	// Name validation
	if !isAlphabetic(userData.Firstname) || !isAlphabetic(userData.Lastname) {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "First name and last name must contain only letters",
		})
		return
	}

	if err := Ascii(userData.Nickname); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Nickname must contain only ASCII characters",
		})
		return
	}
	
	hashedPassword, err := bcrypt.GenerateFromPassword([]byte(userData.Password), bcrypt.DefaultCost)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Error processing registration",
		})
		return
	}

	user := &User{
		NickName:  userData.Nickname,
		Age:       ageInt,
		Gender:    userData.Gender,
		FirstName: userData.Firstname,
		LastName:  userData.Lastname,
		Email:     userData.Email,
		Password:  string(hashedPassword),
	}

	err = InsertUser(db, user)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE constraint failed: users.email") {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error": "Email already taken",
			})
		} else if strings.Contains(err.Error(), "UNIQUE constraint failed: users.nickname") {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error": "Username already taken",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error": "Error processing registration",
			})
		}
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Registration successful",
	})
}
