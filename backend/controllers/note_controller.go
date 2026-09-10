package controllers

import (
	"time"
	"example.com/pkm-app/config"
	"example.com/pkm-app/models"
	"example.com/pkm-app/requests"
	"net/http"
	"github.com/gin-gonic/gin"
)

// get all notes for "All Notes" page for authenticated user (for testing only)
func GetNotes(c *gin.Context){
	var notes []models.Note

	userID := c.Query("user_id")

    if userID == "" {
        c.JSON(http.StatusBadRequest, gin.H{
            "error": "user_id wajib diisi",
        })
        return
    }

	if err := config.DB.Where("deleted = false AND user_id = ?",userID).Find(&notes).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// get data for specified note chosen
func GetNotebyId(c *gin.Context){
	var note models.Note
	paramsId := c.Param("id")

	if noteData := config.DB.First(&note, "id = ?", paramsId).Error; noteData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Note tidak ditemukan",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"note": note,
	})
}

// get all note that has been moves to trash
func GetDeletedNotes(c *gin.Context){
	var notes []models.Note

	userID := c.Query("user_id")

    if userID == "" {
        c.JSON(http.StatusBadRequest, gin.H{
            "error": "user_id wajib diisi",
        })
        return
    }

	if err := config.DB.Where("deleted = true AND user_id = ?", userID).Find(&notes).Error; err != nil{
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	
	c.JSON(http.StatusOK, gin.H{"notes": notes})
}

// add new note data
func CreateNote(c *gin.Context){
	var request requests.CreateNoteRequest

	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	// start transaction
	tx := config.DB.Begin()

	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": tx.Error.Error(),
		})
		return
	}

	// Rollback if error happen during process
	defer func() {
		if r := recover(); r != nil {
			tx.Rollback()
		}
	}()

	note := models.Note{
		UserID:         request.UserID,
		FolderID:       request.FolderID,
		Title:          request.Title,
		Content:        request.Content,
		Summary:        request.Summary,
		Favorite:       request.Favorite,
		ReadingMinutes: request.ReadingMinutes,
		Progress:       request.Progress,
	}

	if err := tx.Create(&note).Error; err != nil {
		tx.Rollback()

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	// insert all relation with tag
	for _, tagID := range request.TagIDs {

		noteTag := models.NoteTag{
			NoteID: note.ID.String(),
			TagID:  tagID,
		}

		if err := tx.Create(&noteTag).Error; err != nil {
			tx.Rollback()

			c.JSON(http.StatusInternalServerError, gin.H{
				"error": err.Error(),
			})
			return
		}
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}
	
	c.JSON(http.StatusCreated, gin.H{
		"message": "Note berhasil dibuat",
		"note":    note,
	})
}

// update note data
func UpdateNote(c *gin.Context){
	paramsId := c.Param("id")

	var request requests.UpdateNoteRequest

	if err := c.ShouldBindJSON(&request); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": err.Error(),
		})
		return
	}

	tx := config.DB.Begin()

	// Jika transaction gagal
	if tx.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": tx.Error.Error(),
		})
		return
	}

	note := models.Note{
		FolderID:       request.FolderID,
		Title:          request.Title,
		Content:        request.Content,
		Summary:        request.Summary,
		Favorite:       request.Favorite,
		ReadingMinutes: request.ReadingMinutes,
		Progress:       request.Progress,
	}

	if err := tx.Where("id = ? ", paramsId).Updates(&note).Error; err != nil {
		tx.Rollback()

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	if err := tx.
		Where("note_id = ?", paramsId).
		Delete(&models.NoteTag{}).Error; err != nil {

		tx.Rollback()

		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	for _, tagID := range request.TagIDs {

		noteTag := models.NoteTag{
			NoteID: paramsId,
			TagID:  tagID,
		}

		if err := tx.Create(&noteTag).Error; err != nil {
			tx.Rollback()

			c.JSON(http.StatusInternalServerError, gin.H{
				"error": err.Error(),
			})
			return
		}
	}

	if err := tx.Commit().Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

}

// update note favorite status (fav & unfav)
func FavNote(c *gin.Context){
	var note models.Note
	paramsId := c.Param("id")

	noteData := config.DB.
    Where("id = ?", paramsId).
    First(&note)
	if noteData.Error != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Note tidak ditemukan",
		})
		return
	}

	var newFav bool
	if (note.Favorite == false){
		newFav = true
	} else {
		newFav = false
	}

	config.DB.Model(&note).Where("id = ?", paramsId).Update("favorite", newFav)

	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dimasukkan ke favorite",
		"note": note,
	})

}

// note deleted trash status (move to trash & restore)
func TrashNote(c *gin.Context){
	var note models.Note
	paramsId := c.Param("id")

	noteData := config.DB.
    Where("id = ?", paramsId).
    First(&note)
	if noteData.Error != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Note tidak ditemukan",
		})
		return
	}

	if (note.Deleted == true){
		config.DB.Model(&note).Where("id = ?", paramsId).Updates(map[string]interface{}{
			"deleted": false,
			"deleted_at": nil,
		})
	} else {
		config.DB.Model(&note).Where("id = ?", paramsId).Updates(map[string]interface{}{
			"deleted": true,
			"deleted_at": time.Now(),
		})
	}
	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dipindahkan ke trash",
		"note": note,
	})
}

// delete note in the trash permanently
func DeleteNote(c *gin.Context){
	var note models.Note
	var noteTag []models.NoteTag
	paramsId := c.Param("id")

	if noteData := config.DB.First(&note, "id = ?", paramsId).Error; noteData != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Note tidak ditemukan",
		})
		return
	}

	config.DB.Where("note_id = ?", paramsId).Delete(&noteTag)

	config.DB.Unscoped().Delete(&note)
	c.JSON(http.StatusOK, gin.H{
		"message": "Note berhasil dihapus",
	})
}